//! Lightweight HTTP probe cache server (`crossusage-cli serve`).
//! Designed for private LAN/Tailscale use so desktop tray clients on other machines
//! can mirror quotas from the host that holds active provider sessions.

use std::collections::{BTreeMap, HashSet};
use std::io::{ErrorKind, Read, Write};
use std::net::{TcpListener, TcpStream};
#[cfg(unix)]
use std::os::unix::fs::PermissionsExt;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, AtomicUsize, Ordering};
use std::sync::{Arc, Mutex, RwLock};
use std::thread;
use std::time::{Duration, Instant};

use anyhow::{bail, Context, Result};
use chrono::Utc;
use crossusage_core::plugin_engine::manifest::LoadedPlugin;
use crossusage_core::plugin_engine::runtime::{MetricLine, PluginOutput};
use serde::Serialize;
use signal_hook::consts::signal::SIGINT;
#[cfg(unix)]
use signal_hook::consts::signal::SIGTERM;
use signal_hook::flag as signal_flag;

use crate::batch_probe;

const MIN_INTERVAL_SEC: u64 = 30;
const REFRESH_THROTTLE_SEC: u64 = 30;
const RATE_LIMIT_BACKOFF_SEC: u64 = 300;
const COLD_RATE_LIMIT_BACKOFF_SEC: u64 = 30;
const CLAUDE_MIN_POLL_SEC: u64 = 300;
const MAX_CONCURRENT_CONNECTIONS: usize = 16;
const CONNECTION_TIMEOUT: Duration = Duration::from_secs(5);
const ACCEPT_POLL_SLEEP: Duration = Duration::from_millis(50);
const LOOP_TICK: Duration = Duration::from_millis(250);

pub struct ServeArgs {
    pub app_data: PathBuf,
    pub version: String,
    pub plugins: Arc<Vec<LoadedPlugin>>,
    pub bind: String,
    pub interval_sec: u64,
    pub token: Option<String>,
    pub plugin_ids: Vec<String>,
}

#[derive(Debug, Default)]
struct ServeCache {
    outputs: BTreeMap<String, PluginOutput>,
    updated_at_ms: Option<i64>,
    last_refresh_started: Option<Instant>,
    refreshing: bool,
    last_probed_at: BTreeMap<String, Instant>,
    backoff_until: BTreeMap<String, Instant>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct HealthResponse<'a> {
    ok: bool,
    version: &'a str,
    providers: Vec<String>,
    cached_count: usize,
    updated_at_ms: Option<i64>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct ProbeResponse<'a> {
    version: &'a str,
    updated_at_ms: Option<i64>,
    outputs: Vec<PluginOutput>,
}

struct ServerContext {
    app_data: PathBuf,
    version: String,
    selected_plugins: Vec<LoadedPlugin>,
    token: Option<String>,
    cache: RwLock<ServeCache>,
    refresh_mutex: Mutex<()>,
    stop_flag: Arc<AtomicBool>,
}

struct ConnectionLimiter {
    active: Arc<AtomicUsize>,
    max: usize,
}

struct ConnectionPermit {
    active: Arc<AtomicUsize>,
}

impl ConnectionLimiter {
    fn new(max: usize) -> Self {
        Self {
            active: Arc::new(AtomicUsize::new(0)),
            max,
        }
    }

    fn acquire(&self) -> Option<ConnectionPermit> {
        loop {
            let active = self.active.load(Ordering::Acquire);
            if active >= self.max {
                return None;
            }
            if self
                .active
                .compare_exchange(active, active + 1, Ordering::AcqRel, Ordering::Acquire)
                .is_ok()
            {
                return Some(ConnectionPermit {
                    active: Arc::clone(&self.active),
                });
            }
        }
    }
}

impl Drop for ConnectionPermit {
    fn drop(&mut self) {
        self.active.fetch_sub(1, Ordering::AcqRel);
    }
}

struct RefreshingGuard<'a> {
    cache: &'a RwLock<ServeCache>,
}

impl Drop for RefreshingGuard<'_> {
    fn drop(&mut self) {
        if let Ok(mut guard) = self.cache.write() {
            guard.refreshing = false;
        }
    }
}

fn resolve_token(cli_token: Option<String>) -> Option<String> {
    let candidate = cli_token.or_else(|| std::env::var("CROSSUSAGE_SERVE_TOKEN").ok());
    candidate
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
}

fn resolve_selected_plugins(
    all_plugins: &[LoadedPlugin],
    requested_ids: &[String],
) -> Result<Vec<LoadedPlugin>> {
    if requested_ids.is_empty() {
        if all_plugins.is_empty() {
            bail!("No plugins discovered; nothing to serve.");
        }
        return Ok(all_plugins.to_vec());
    }

    let mut selected = Vec::new();
    let mut seen = std::collections::HashSet::new();
    for raw in requested_ids {
        let id = raw.trim();
        if id.is_empty() || !seen.insert(id.to_string()) {
            continue;
        }
        let plugin = all_plugins
            .iter()
            .find(|p| p.manifest.id == id)
            .with_context(|| format!("Unknown plugin id: {id}"))?;
        selected.push(plugin.clone());
    }

    if selected.is_empty() {
        bail!("No valid plugin ids specified.");
    }
    Ok(selected)
}

fn register_stop_flag() -> Result<Arc<AtomicBool>> {
    let stop = Arc::new(AtomicBool::new(false));
    signal_flag::register(SIGINT, Arc::clone(&stop)).context("register SIGINT for serve")?;
    #[cfg(unix)]
    signal_flag::register(SIGTERM, Arc::clone(&stop)).context("register SIGTERM for serve")?;
    Ok(stop)
}

fn metric_line_label(line: &MetricLine) -> &str {
    match line {
        MetricLine::Text { label, .. }
        | MetricLine::Progress { label, .. }
        | MetricLine::Badge { label, .. }
        | MetricLine::BarChart { label, .. } => label.as_str(),
    }
}

fn is_error_output(out: &PluginOutput) -> bool {
    if out.lines.is_empty() {
        return true;
    }
    if out.lines.len() == 1 {
        return matches!(
            &out.lines[0],
            MetricLine::Badge { label, .. } | MetricLine::Text { label, .. } if label == "Error"
        );
    }
    false
}

fn has_progress_lines(out: &PluginOutput) -> bool {
    out.lines
        .iter()
        .any(|line| matches!(line, MetricLine::Progress { .. }))
}

fn is_rate_limited_degraded(out: &PluginOutput) -> bool {
    if has_progress_lines(out) {
        return false;
    }
    if out.warning.is_some() {
        return true;
    }
    out.lines.iter().any(|line| {
        matches!(
            line,
            MetricLine::Badge { label, text, .. }
                if label == "Status" && text.to_ascii_lowercase().contains("rate limit")
        )
    })
}

fn merge_cache_output(existing: Option<&PluginOutput>, incoming: PluginOutput) -> PluginOutput {
    let Some(prev) = existing else {
        return incoming;
    };
    if is_error_output(&incoming) && !is_error_output(prev) {
        return prev.clone();
    }
    if has_progress_lines(prev) && is_rate_limited_degraded(&incoming) {
        let mut merged_lines = Vec::new();
        let mut seen_labels = HashSet::new();
        for line in &prev.lines {
            if matches!(line, MetricLine::Progress { .. }) {
                seen_labels.insert(metric_line_label(line).to_string());
                merged_lines.push(line.clone());
            }
        }
        for line in incoming.lines {
            let label = metric_line_label(&line);
            let is_transient_rate_badge = matches!(
                &line,
                MetricLine::Badge { label: l, text, .. }
                    if l == "Status" && text.to_ascii_lowercase().contains("rate limit")
            );
            if is_transient_rate_badge || label == "Note" {
                continue;
            }
            if seen_labels.insert(label.to_string()) {
                merged_lines.push(line);
            }
        }
        return PluginOutput {
            provider_id: incoming.provider_id,
            display_name: incoming.display_name,
            plan: incoming.plan.or_else(|| prev.plan.clone()),
            warning: None,
            lines: merged_lines,
            icon_url: if incoming.icon_url.trim().is_empty() {
                prev.icon_url.clone()
            } else {
                incoming.icon_url
            },
        };
    }
    incoming
}

fn serve_cache_path(app_data: &Path) -> PathBuf {
    app_data.join("serve-cache.json")
}

fn load_persisted_cache(path: &Path) -> BTreeMap<String, PluginOutput> {
    let raw = match std::fs::read_to_string(path) {
        Ok(s) => s,
        Err(_) => return BTreeMap::new(),
    };
    let parsed: BTreeMap<String, PluginOutput> = match serde_json::from_str(&raw) {
        Ok(map) => map,
        Err(_) => return BTreeMap::new(),
    };
    parsed
        .into_iter()
        .filter(|(_, out)| !is_error_output(out) && !is_rate_limited_degraded(out))
        .collect()
}

fn save_persisted_cache(path: &Path, outputs: &BTreeMap<String, PluginOutput>) {
    let healthy: BTreeMap<&String, &PluginOutput> = outputs
        .iter()
        .filter(|(_, out)| !is_error_output(out) && !is_rate_limited_degraded(out))
        .collect();
    if healthy.is_empty() {
        return;
    }
    if let Some(parent) = path.parent() {
        if let Err(err) = std::fs::create_dir_all(parent) {
            log::debug!("serve cache create_dir_all failed: {err}");
            return;
        }
    }
    let body = match serde_json::to_string(&healthy) {
        Ok(s) => s,
        Err(err) => {
            log::debug!("serve cache serialize failed: {err}");
            return;
        }
    };
    let tmp_path = path.with_extension("json.tmp");
    if let Err(err) = std::fs::write(&tmp_path, body.as_bytes()) {
        log::debug!("serve cache write failed: {err}");
        return;
    }
    #[cfg(unix)]
    if let Err(err) = std::fs::set_permissions(&tmp_path, std::fs::Permissions::from_mode(0o600)) {
        log::debug!("serve cache chmod failed: {err}");
    }
    if let Err(err) = std::fs::rename(&tmp_path, path) {
        log::debug!("serve cache rename failed: {err}");
        let _ = std::fs::remove_file(&tmp_path);
    }
}

fn should_skip_probe(cache: &ServeCache, provider_id: &str, is_background: bool, now: Instant) -> bool {
    if cache
        .backoff_until
        .get(provider_id)
        .is_some_and(|&until| now < until && cache.outputs.contains_key(provider_id))
    {
        return true;
    }
    if is_background
        && provider_id == "claude"
        && cache.outputs.get(provider_id).is_some_and(has_progress_lines)
        && cache.last_probed_at.get(provider_id).is_some_and(|&last| {
            now.saturating_duration_since(last) < Duration::from_secs(CLAUDE_MIN_POLL_SEC)
        })
    {
        return true;
    }
    false
}

fn refresh_plugins_into_cache(ctx: &ServerContext, filter_ids: Option<&[String]>) {
    let _refresh_lock = ctx
        .refresh_mutex
        .lock()
        .unwrap_or_else(|poisoned| poisoned.into_inner());

    let is_background = filter_ids.is_none();
    let now = Instant::now();
    let targets: Vec<&LoadedPlugin> = {
        let mut cache = ctx
            .cache
            .write()
            .unwrap_or_else(|poisoned| poisoned.into_inner());
        cache.refreshing = true;
        cache.last_refresh_started = Some(now);
        let candidates: Vec<&LoadedPlugin> = match filter_ids {
            Some(ids) if !ids.is_empty() => ctx
                .selected_plugins
                .iter()
                .filter(|p| ids.iter().any(|id| id == &p.manifest.id))
                .collect(),
            _ => ctx.selected_plugins.iter().collect(),
        };
        candidates
            .into_iter()
            .filter(|plugin| !should_skip_probe(&cache, &plugin.manifest.id, is_background, now))
            .collect()
    };
    let _guard = RefreshingGuard { cache: &ctx.cache };

    thread::scope(|scope| {
        for plugin in targets {
            if ctx.stop_flag.load(Ordering::Acquire) {
                break;
            }
            scope.spawn(move || {
                if ctx.stop_flag.load(Ordering::Acquire) {
                    return;
                }
                let out = batch_probe::run_probe_with_timeout(
                    plugin,
                    &ctx.app_data,
                    &ctx.version,
                    Some(&ctx.stop_flag),
                );
                let rate_limited = is_rate_limited_degraded(&out);
                let finished_at = Instant::now();
                let now_ms = Utc::now().timestamp_millis();
                let id = plugin.manifest.id.clone();
                let snapshot_to_persist = {
                    let mut cache = ctx
                        .cache
                        .write()
                        .unwrap_or_else(|poisoned| poisoned.into_inner());
                    cache.last_probed_at.insert(id.clone(), finished_at);
                    let merged = merge_cache_output(cache.outputs.get(&id), out);
                    if rate_limited {
                        let backoff_sec = if has_progress_lines(&merged) {
                            RATE_LIMIT_BACKOFF_SEC
                        } else {
                            COLD_RATE_LIMIT_BACKOFF_SEC
                        };
                        cache.backoff_until.insert(
                            id.clone(),
                            finished_at + Duration::from_secs(backoff_sec),
                        );
                    } else {
                        cache.backoff_until.remove(&id);
                    }
                    let should_persist = !is_error_output(&merged) && !is_rate_limited_degraded(&merged);
                    cache.outputs.insert(id, merged);
                    cache.updated_at_ms = Some(now_ms);
                    should_persist.then(|| cache.outputs.clone())
                };
                if let Some(snapshot) = snapshot_to_persist {
                    save_persisted_cache(&serve_cache_path(&ctx.app_data), &snapshot);
                }
            });
        }
    });
}

fn maybe_refresh_on_demand(ctx: &ServerContext, filter_ids: Option<&[String]>) {
    let should_refresh = {
        let cache = ctx
            .cache
            .read()
            .unwrap_or_else(|poisoned| poisoned.into_inner());
        if cache.refreshing {
            false
        } else {
            match cache.last_refresh_started {
                None => true,
                Some(started) => started.elapsed() >= Duration::from_secs(REFRESH_THROTTLE_SEC),
            }
        }
    };
    if should_refresh {
        refresh_plugins_into_cache(ctx, filter_ids);
    }
}

pub fn run(args: ServeArgs) -> Result<()> {
    let selected_plugins = resolve_selected_plugins(&args.plugins, &args.plugin_ids)?;
    let stop_flag = register_stop_flag()?;
    let interval_sec = args.interval_sec.max(MIN_INTERVAL_SEC);
    let token = resolve_token(args.token);

    let listener = TcpListener::bind(&args.bind)
        .with_context(|| format!("bind remote probe HTTP server on {}", args.bind))?;
    listener
        .set_nonblocking(true)
        .context("set nonblocking mode on serve listener")?;

    let provider_list: Vec<String> = selected_plugins
        .iter()
        .map(|p| p.manifest.id.clone())
        .collect();
    eprintln!(
        "crossusage-cli serve: listening on http://{} (interval {}s, auth={}, providers={})",
        args.bind,
        interval_sec,
        if token.is_some() { "bearer" } else { "none" },
        provider_list.join(",")
    );

    let seeded_outputs = load_persisted_cache(&serve_cache_path(&args.app_data));
    let seeded_updated_at_ms = (!seeded_outputs.is_empty()).then(|| Utc::now().timestamp_millis());
    let initial_cache = ServeCache {
        outputs: seeded_outputs,
        updated_at_ms: seeded_updated_at_ms,
        ..ServeCache::default()
    };

    let ctx = Arc::new(ServerContext {
        app_data: args.app_data,
        version: args.version,
        selected_plugins,
        token,
        cache: RwLock::new(initial_cache),
        refresh_mutex: Mutex::new(()),
        stop_flag: Arc::clone(&stop_flag),
    });

    // Background polling thread refreshes cached provider probes immediately and on schedule.
    let refresher_ctx = Arc::clone(&ctx);
    let refresher_handle = thread::spawn(move || {
        let interval = Duration::from_secs(interval_sec);
        while !refresher_ctx.stop_flag.load(Ordering::Acquire) {
            refresh_plugins_into_cache(&refresher_ctx, None);
            let deadline = Instant::now() + interval;
            while Instant::now() < deadline {
                if refresher_ctx.stop_flag.load(Ordering::Acquire) {
                    return;
                }
                thread::sleep(LOOP_TICK);
            }
        }
    });

    let limiter = ConnectionLimiter::new(MAX_CONCURRENT_CONNECTIONS);
    while !stop_flag.load(Ordering::Acquire) {
        match listener.accept() {
            Ok((mut stream, _addr)) => {
                let Some(permit) = limiter.acquire() else {
                    let _ = stream.set_write_timeout(Some(CONNECTION_TIMEOUT));
                    let _ = stream.write_all(
                        http_json_response(
                            "503 Service Unavailable",
                            r#"{"error":"too_many_connections"}"#,
                        )
                        .as_bytes(),
                    );
                    let _ = stream.flush();
                    continue;
                };
                let conn_ctx = Arc::clone(&ctx);
                thread::spawn(move || handle_connection(stream, conn_ctx, permit));
            }
            Err(err) if err.kind() == ErrorKind::WouldBlock => {
                thread::sleep(ACCEPT_POLL_SLEEP);
            }
            Err(err) => {
                log::debug!("serve accept error: {}", err);
                thread::sleep(ACCEPT_POLL_SLEEP);
            }
        }
    }

    eprintln!("crossusage-cli serve: shutting down");
    let _ = refresher_handle.join();
    Ok(())
}

fn handle_connection(mut stream: TcpStream, ctx: Arc<ServerContext>, _permit: ConnectionPermit) {
    let _ = stream.set_read_timeout(Some(CONNECTION_TIMEOUT));
    let _ = stream.set_write_timeout(Some(CONNECTION_TIMEOUT));

    let mut buf = [0u8; 4096];
    let n = match stream.read(&mut buf) {
        Ok(n) if n > 0 => n,
        _ => return,
    };
    let request = String::from_utf8_lossy(&buf[..n]);
    let response = handle_raw_request(&request, &ctx);
    let _ = stream.write_all(response.as_bytes());
    let _ = stream.flush();
}

fn handle_raw_request(request: &str, ctx: &ServerContext) -> String {
    if has_origin_header(request) {
        return http_json_response(
            "403 Forbidden",
            r#"{"error":"browser_request_not_allowed"}"#,
        );
    }

    if let Some(expected) = ctx.token.as_deref() {
        if !authorized_bearer(request, expected) {
            return http_json_response("401 Unauthorized", r#"{"error":"unauthorized"}"#);
        }
    }

    let first_line = request.lines().next().unwrap_or("");
    let mut parts = first_line.split_whitespace();
    let method = parts.next().unwrap_or("");
    let raw_target = parts.next().unwrap_or("");

    if method != "GET" {
        return http_json_response(
            "405 Method Not Allowed",
            r#"{"error":"method_not_allowed"}"#,
        );
    }

    let (raw_path, query) = match raw_target.split_once('?') {
        Some((p, q)) => (p, q),
        None => (raw_target, ""),
    };
    let path = if raw_path.len() > 1 {
        raw_path.trim_end_matches('/')
    } else {
        raw_path
    };

    match path {
        "/v1/health" => build_health_response(ctx),
        "/v1/probe" => build_probe_response(ctx, query),
        _ => http_json_response("404 Not Found", r#"{"error":"not_found"}"#),
    }
}

fn build_health_response(ctx: &ServerContext) -> String {
    let providers: Vec<String> = ctx
        .selected_plugins
        .iter()
        .map(|p| p.manifest.id.clone())
        .collect();
    let cache = ctx
        .cache
        .read()
        .unwrap_or_else(|poisoned| poisoned.into_inner());
    let payload = HealthResponse {
        ok: true,
        version: &ctx.version,
        providers,
        cached_count: cache.outputs.len(),
        updated_at_ms: cache.updated_at_ms,
    };
    match serde_json::to_string(&payload) {
        Ok(body) => http_json_response("200 OK", &body),
        Err(_) => http_json_response(
            "500 Internal Server Error",
            r#"{"error":"serialization_failed"}"#,
        ),
    }
}

fn build_probe_response(ctx: &ServerContext, query: &str) -> String {
    let (providers_filter, refresh) = parse_probe_query(query);
    if refresh {
        maybe_refresh_on_demand(ctx, providers_filter.as_deref());
    }

    let cache = ctx
        .cache
        .read()
        .unwrap_or_else(|poisoned| poisoned.into_inner());
    let outputs: Vec<PluginOutput> = match providers_filter {
        Some(ids) => {
            let mut filtered = Vec::new();
            for id in ids {
                if let Some(output) = cache.outputs.get(&id) {
                    filtered.push(output.clone());
                }
            }
            filtered
        }
        None => ctx
            .selected_plugins
            .iter()
            .filter_map(|p| cache.outputs.get(&p.manifest.id).cloned())
            .collect(),
    };

    let payload = ProbeResponse {
        version: &ctx.version,
        updated_at_ms: cache.updated_at_ms,
        outputs,
    };
    match serde_json::to_string(&payload) {
        Ok(body) => http_json_response("200 OK", &body),
        Err(_) => http_json_response(
            "500 Internal Server Error",
            r#"{"error":"serialization_failed"}"#,
        ),
    }
}

fn parse_probe_query(query: &str) -> (Option<Vec<String>>, bool) {
    let mut providers: Option<Vec<String>> = None;
    let mut refresh = false;
    for pair in query.split('&') {
        if pair.is_empty() {
            continue;
        }
        let (k, v) = pair.split_once('=').unwrap_or((pair, ""));
        match k {
            "providers" => {
                let mut list = Vec::new();
                for item in v.split(',') {
                    let trimmed = item.trim();
                    if !trimmed.is_empty() && !list.iter().any(|x| x == trimmed) {
                        list.push(trimmed.to_string());
                    }
                }
                if !list.is_empty() {
                    providers = Some(list);
                }
            }
            "refresh" => {
                refresh = matches!(v.trim(), "1" | "true" | "yes");
            }
            _ => {}
        }
    }
    (providers, refresh)
}

fn header_value<'a>(request: &'a str, name: &str) -> Option<&'a str> {
    for line in request.lines().skip(1) {
        if line.trim().is_empty() {
            break;
        }
        if let Some((key, value)) = line.split_once(':') {
            if key.trim().eq_ignore_ascii_case(name) {
                return Some(value.trim());
            }
        }
    }
    None
}

fn has_origin_header(request: &str) -> bool {
    header_value(request, "Origin")
        .map(|v| !v.is_empty())
        .unwrap_or(false)
}

fn authorized_bearer(request: &str, expected: &str) -> bool {
    let Some(header) = header_value(request, "Authorization") else {
        return false;
    };
    let Some((scheme, token)) = header.split_once(' ') else {
        return false;
    };
    scheme.eq_ignore_ascii_case("Bearer") && token.trim() == expected
}

fn http_json_response(status: &str, body: &str) -> String {
    format!(
        "HTTP/1.1 {status}\r\nContent-Type: application/json\r\nContent-Length: {}\r\nCache-Control: no-store\r\nConnection: close\r\n\r\n{body}",
        body.len()
    )
}

#[cfg(test)]
mod tests {
    use super::*;
    use crossusage_core::plugin_engine::manifest::{ManifestLine, PluginManifest};
    use crossusage_core::plugin_engine::runtime::MetricLine;

    fn sample_plugin(id: &str, name: &str) -> LoadedPlugin {
        LoadedPlugin {
            manifest: PluginManifest {
                schema_version: 1,
                id: id.to_string(),
                name: name.to_string(),
                version: "1.0.0".to_string(),
                entry: "plugin.js".to_string(),
                icon: "icon.svg".to_string(),
                brand_color: None,
                lines: Vec::<ManifestLine>::new(),
                links: Vec::new(),
            },
            plugin_dir: PathBuf::from("/tmp"),
            entry_script: String::new(),
            icon_data_url: String::new(),
            icon_file_path: PathBuf::from("/tmp/icon.svg"),
        }
    }

    fn sample_output(id: &str, name: &str) -> PluginOutput {
        PluginOutput {
            provider_id: id.to_string(),
            display_name: name.to_string(),
            plan: Some("Max".to_string()),
            warning: None,
            lines: vec![MetricLine::Badge {
                label: "Status".to_string(),
                text: "OK".to_string(),
                color: None,
                subtitle: None,
            }],
            icon_url: String::new(),
        }
    }

    fn make_test_ctx(token: Option<&str>) -> ServerContext {
        let mut outputs = BTreeMap::new();
        outputs.insert("claude".to_string(), sample_output("claude", "Claude"));
        outputs.insert("codex".to_string(), sample_output("codex", "Codex"));
        ServerContext {
            app_data: PathBuf::from("/tmp"),
            version: "1.6.1".to_string(),
            selected_plugins: vec![
                sample_plugin("claude", "Claude"),
                sample_plugin("codex", "Codex"),
            ],
            token: token.map(str::to_string),
            cache: RwLock::new(ServeCache {
                outputs,
                updated_at_ms: Some(1_700_000_000_000),
                last_refresh_started: None,
                refreshing: false,
                last_probed_at: BTreeMap::new(),
                backoff_until: BTreeMap::new(),
            }),
            refresh_mutex: Mutex::new(()),
            stop_flag: Arc::new(AtomicBool::new(false)),
        }
    }

    fn split_status_and_body(raw: &str) -> (&str, serde_json::Value) {
        let (head, body) = raw.split_once("\r\n\r\n").expect("HTTP response split");
        let status = head.lines().next().expect("status line");
        let json = serde_json::from_str(body).expect("JSON body");
        (status, json)
    }

    #[test]
    fn health_returns_ok_and_providers() {
        let ctx = make_test_ctx(None);
        let res = handle_raw_request("GET /v1/health HTTP/1.1\r\nHost: localhost\r\n\r\n", &ctx);
        let (status, json) = split_status_and_body(&res);
        assert_eq!(status, "HTTP/1.1 200 OK");
        assert_eq!(json["ok"], true);
        assert_eq!(json["version"], "1.6.1");
        assert_eq!(json["cachedCount"], 2);
        assert_eq!(json["providers"], serde_json::json!(["claude", "codex"]));
    }

    #[test]
    fn probe_filters_requested_providers() {
        let ctx = make_test_ctx(None);
        let res = handle_raw_request(
            "GET /v1/probe?providers=claude HTTP/1.1\r\nHost: localhost\r\n\r\n",
            &ctx,
        );
        let (status, json) = split_status_and_body(&res);
        assert_eq!(status, "HTTP/1.1 200 OK");
        let arr = json["outputs"].as_array().expect("outputs array");
        assert_eq!(arr.len(), 1);
        assert_eq!(arr[0]["providerId"], "claude");
    }

    #[test]
    fn bearer_auth_enforced_when_configured() {
        let ctx = make_test_ctx(Some("secret-token"));
        let missing =
            handle_raw_request("GET /v1/health HTTP/1.1\r\nHost: localhost\r\n\r\n", &ctx);
        assert!(missing.starts_with("HTTP/1.1 401 Unauthorized"));

        let wrong = handle_raw_request(
            "GET /v1/health HTTP/1.1\r\nHost: localhost\r\nAuthorization: Bearer nope\r\n\r\n",
            &ctx,
        );
        assert!(wrong.starts_with("HTTP/1.1 401 Unauthorized"));

        let valid = handle_raw_request(
            "GET /v1/health HTTP/1.1\r\nHost: localhost\r\nauthorization: bearer secret-token\r\n\r\n",
            &ctx,
        );
        assert!(valid.starts_with("HTTP/1.1 200 OK"));
    }

    #[test]
    fn rejects_origin_header_and_unknown_routes() {
        let ctx = make_test_ctx(None);
        let browser = handle_raw_request(
            "GET /v1/health HTTP/1.1\r\nHost: localhost\r\nOrigin: https://example.com\r\n\r\n",
            &ctx,
        );
        assert!(browser.starts_with("HTTP/1.1 403 Forbidden"));

        let method =
            handle_raw_request("POST /v1/probe HTTP/1.1\r\nHost: localhost\r\n\r\n", &ctx);
        assert!(method.starts_with("HTTP/1.1 405 Method Not Allowed"));

        let not_found =
            handle_raw_request("GET /v1/missing HTTP/1.1\r\nHost: localhost\r\n\r\n", &ctx);
        assert!(not_found.starts_with("HTTP/1.1 404 Not Found"));
    }

    #[test]
    fn resolve_selected_plugins_errors_on_unknown_id() {
        let plugins = vec![sample_plugin("claude", "Claude")];
        let err = resolve_selected_plugins(&plugins, &["unknown".to_string()])
            .expect_err("unknown id should error");
        assert!(err.to_string().contains("Unknown plugin id"));
    }

    fn sample_progress_output(id: &str, used: f64) -> PluginOutput {
        use crossusage_core::plugin_engine::runtime::ProgressFormat;
        PluginOutput {
            provider_id: id.to_string(),
            display_name: "Claude".to_string(),
            plan: Some("Max".to_string()),
            warning: None,
            lines: vec![
                MetricLine::Progress {
                    label: "Weekly".to_string(),
                    used,
                    limit: 100.0,
                    format: ProgressFormat::Percent,
                    resets_at: Some("2026-12-01T00:00:00Z".to_string()),
                    period_duration_ms: Some(604_800_000),
                    color: None,
                    session_start_signal: None,
                },
                MetricLine::Progress {
                    label: "Fable".to_string(),
                    used: 100.0,
                    limit: 100.0,
                    format: ProgressFormat::Percent,
                    resets_at: Some("2026-12-01T00:00:00Z".to_string()),
                    period_duration_ms: Some(604_800_000),
                    color: None,
                    session_start_signal: None,
                },
                MetricLine::Text {
                    label: "Today".to_string(),
                    value: "$1.83".to_string(),
                    color: None,
                    subtitle: None,
                    model_breakdown: None,
                    status_dot: None,
                    expiry_tooltip: None,
                    reset_credit_expiries: None,
                },
            ],
            icon_url: "svg-data".to_string(),
        }
    }

    #[test]
    fn merge_cache_output_preserves_good_cache_on_transient_error() {
        let cached = sample_progress_output("claude", 54.0);
        let err_output = PluginOutput {
            provider_id: "claude".to_string(),
            display_name: "Claude".to_string(),
            plan: None,
            warning: None,
            lines: vec![MetricLine::Text {
                label: "Error".to_string(),
                value: "Probe timed out".to_string(),
                color: None,
                subtitle: None,
                model_breakdown: None,
                status_dot: None,
                expiry_tooltip: None,
                reset_credit_expiries: None,
            }],
            icon_url: String::new(),
        };

        let merged = merge_cache_output(Some(&cached), err_output);
        assert_eq!(merged.lines.len(), 3);
        assert!(has_progress_lines(&merged));
    }

    #[test]
    fn merge_cache_output_preserves_progress_lines_when_rate_limited() {
        let cached = sample_progress_output("claude", 54.0);
        let rate_limited = PluginOutput {
            provider_id: "claude".to_string(),
            display_name: "Claude".to_string(),
            plan: Some("Max 5x".to_string()),
            warning: Some("Updates blocked by Anthropic — retry in ~now".to_string()),
            lines: vec![
                MetricLine::Badge {
                    label: "Status".to_string(),
                    text: "Rate limited, retry in ~now".to_string(),
                    color: Some("#f59e0b".to_string()),
                    subtitle: None,
                },
                MetricLine::Text {
                    label: "Today".to_string(),
                    value: "$2.10".to_string(),
                    color: None,
                    subtitle: None,
                    model_breakdown: None,
                    status_dot: None,
                    expiry_tooltip: None,
                    reset_credit_expiries: None,
                },
                MetricLine::Text {
                    label: "Note".to_string(),
                    value: "Live usage rate limited".to_string(),
                    color: None,
                    subtitle: None,
                    model_breakdown: None,
                    status_dot: None,
                    expiry_tooltip: None,
                    reset_credit_expiries: None,
                },
            ],
            icon_url: String::new(),
        };

        let merged = merge_cache_output(Some(&cached), rate_limited);
        assert!(merged.warning.is_none());
        assert_eq!(merged.plan.as_deref(), Some("Max 5x"));
        assert_eq!(merged.icon_url, "svg-data");
        assert!(merged.lines.iter().any(|l| metric_line_label(l) == "Weekly"));
        assert!(merged.lines.iter().any(|l| metric_line_label(l) == "Fable"));
        assert!(merged.lines.iter().any(|l| metric_line_label(l) == "Today"));
        assert!(!merged.lines.iter().any(|l| metric_line_label(l) == "Status"));
        assert!(!merged.lines.iter().any(|l| metric_line_label(l) == "Note"));
    }

    #[test]
    fn merge_cache_output_updates_when_fresh_progress_lines_arrive() {
        let cached = sample_progress_output("claude", 54.0);
        let fresh = sample_progress_output("claude", 62.0);
        let merged = merge_cache_output(Some(&cached), fresh);
        match &merged.lines[0] {
            MetricLine::Progress { used, .. } => assert_eq!(*used, 62.0),
            other => panic!("expected progress line, got {other:?}"),
        }
    }

    #[test]
    fn persisted_cache_round_trips_healthy_outputs_and_skips_degraded() {
        let dir = std::env::temp_dir().join(format!(
            "cu-serve-cache-test-{}-{}",
            std::process::id(),
            Utc::now().timestamp_nanos_opt().unwrap_or(0)
        ));
        let path = serve_cache_path(&dir);

        let mut map = BTreeMap::new();
        map.insert("claude".to_string(), sample_progress_output("claude", 54.0));
        map.insert(
            "broken".to_string(),
            PluginOutput {
                provider_id: "broken".to_string(),
                display_name: "Broken".to_string(),
                plan: None,
                warning: None,
                lines: vec![MetricLine::Text {
                    label: "Error".to_string(),
                    value: "Timeout".to_string(),
                    color: None,
                    subtitle: None,
                    model_breakdown: None,
                    status_dot: None,
                    expiry_tooltip: None,
                    reset_credit_expiries: None,
                }],
                icon_url: String::new(),
            },
        );
        map.insert(
            "ratelimited".to_string(),
            PluginOutput {
                provider_id: "ratelimited".to_string(),
                display_name: "RateLimited".to_string(),
                plan: None,
                warning: Some("Updates blocked".to_string()),
                lines: vec![MetricLine::Badge {
                    label: "Status".to_string(),
                    text: "Rate limited, retry in 5m".to_string(),
                    color: None,
                    subtitle: None,
                }],
                icon_url: String::new(),
            },
        );

        save_persisted_cache(&path, &map);
        let loaded = load_persisted_cache(&path);
        let _ = std::fs::remove_dir_all(&dir);

        assert_eq!(loaded.len(), 1);
        assert!(loaded.contains_key("claude"));
        assert!(!loaded.contains_key("broken"));
        assert!(!loaded.contains_key("ratelimited"));
    }
}

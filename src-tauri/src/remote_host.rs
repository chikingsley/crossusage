use crossusage_core::plugin_engine::runtime::PluginOutput;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::fs;
use std::path::{Path, PathBuf};
use std::time::Duration;

const CONFIG_FILENAME: &str = "remote-host.json";
const HEALTH_TIMEOUT: Duration = Duration::from_secs(8);
const PROBE_TIMEOUT: Duration = Duration::from_secs(20);

#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RemoteHostConfig {
    pub url: String,
    #[serde(default)]
    pub token: String,
}

impl RemoteHostConfig {
    pub fn is_enabled(&self) -> bool {
        !self.url.trim().is_empty()
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RemoteHostHealth {
    pub ok: bool,
    pub version: String,
    #[serde(default)]
    pub providers: Vec<String>,
    #[serde(default)]
    pub cached_count: usize,
    #[serde(default)]
    pub updated_at_ms: Option<i64>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
struct RemoteProbeResponse {
    #[allow(dead_code)]
    #[serde(default)]
    version: String,
    #[allow(dead_code)]
    #[serde(default)]
    updated_at_ms: Option<i64>,
    #[serde(default)]
    outputs: Vec<PluginOutput>,
}

pub fn config_path(app_data_dir: &Path) -> PathBuf {
    app_data_dir.join(CONFIG_FILENAME)
}

pub fn normalize_remote_url(raw: &str) -> Result<String, String> {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return Ok(String::new());
    }
    let after_scheme = if let Some(rest) = trimmed.strip_prefix("http://") {
        rest
    } else if let Some(rest) = trimmed.strip_prefix("https://") {
        rest
    } else {
        return Err("Remote URL must start with http:// or https://".to_string());
    };

    let host_part = after_scheme.split('/').next().unwrap_or("");
    if host_part.is_empty() || trimmed.chars().any(char::is_whitespace) {
        return Err("Remote URL is missing a valid host".to_string());
    }

    Ok(trimmed.trim_end_matches('/').to_string())
}

pub fn load_config(app_data_dir: &Path) -> RemoteHostConfig {
    let path = config_path(app_data_dir);
    if let Ok(raw) = fs::read_to_string(&path) {
        if let Ok(parsed) = serde_json::from_str::<RemoteHostConfig>(&raw) {
            if let Ok(url) = normalize_remote_url(&parsed.url) {
                if !url.is_empty() {
                    return RemoteHostConfig {
                        url,
                        token: parsed.token.trim().to_string(),
                    };
                }
            }
        }
    }

    let env_url = std::env::var("CROSSUSAGE_REMOTE_URL").unwrap_or_default();
    if let Ok(url) = normalize_remote_url(&env_url) {
        if !url.is_empty() {
            let env_token = std::env::var("CROSSUSAGE_REMOTE_TOKEN")
                .unwrap_or_default()
                .trim()
                .to_string();
            return RemoteHostConfig {
                url,
                token: env_token,
            };
        }
    }

    RemoteHostConfig::default()
}

pub fn save_config(
    app_data_dir: &Path,
    url: &str,
    token: &str,
) -> Result<RemoteHostConfig, String> {
    let normalized = normalize_remote_url(url)?;
    let cfg = if normalized.is_empty() {
        RemoteHostConfig::default()
    } else {
        RemoteHostConfig {
            url: normalized,
            token: token.trim().to_string(),
        }
    };

    fs::create_dir_all(app_data_dir)
        .map_err(|e| format!("Failed to create app data dir: {}", e))?;
    let path = config_path(app_data_dir);
    let json = serde_json::to_string_pretty(&cfg)
        .map_err(|e| format!("Failed to serialize remote host config: {}", e))?;
    fs::write(&path, json).map_err(|e| format!("Failed to save {}: {}", path.display(), e))?;

    #[cfg(unix)]
    if !cfg.token.is_empty() {
        use std::os::unix::fs::PermissionsExt;
        let _ = fs::set_permissions(&path, fs::Permissions::from_mode(0o600));
    }

    Ok(cfg)
}

fn build_client(timeout: Duration) -> Result<reqwest::blocking::Client, String> {
    reqwest::blocking::Client::builder()
        .timeout(timeout)
        .build()
        .map_err(|e| format!("Failed to build HTTP client: {}", e))
}

fn apply_auth(
    req: reqwest::blocking::RequestBuilder,
    token: &str,
) -> reqwest::blocking::RequestBuilder {
    let trimmed = token.trim();
    if trimmed.is_empty() {
        req
    } else {
        req.bearer_auth(trimmed)
    }
}

pub fn test_connection(url: &str, token: &str) -> Result<RemoteHostHealth, String> {
    let normalized = normalize_remote_url(url)?;
    if normalized.is_empty() {
        return Err("Enter a Remote URL first.".to_string());
    }

    let endpoint = format!("{}/v1/health", normalized);
    let client = build_client(HEALTH_TIMEOUT)?;
    let resp = apply_auth(client.get(&endpoint), token)
        .send()
        .map_err(|e| format!("Connection failed: {}", e))?;
    let status = resp.status();
    if !status.is_success() {
        return Err(format!("Remote host returned HTTP {}", status));
    }
    resp.json::<RemoteHostHealth>()
        .map_err(|e| format!("Invalid health response JSON: {}", e))
}

pub fn fetch_remote_probes(
    config: &RemoteHostConfig,
    provider_ids: &[String],
    force_refresh: bool,
) -> Result<HashMap<String, PluginOutput>, String> {
    let normalized = normalize_remote_url(&config.url)?;
    if normalized.is_empty() {
        return Err("Remote probe host URL is empty".to_string());
    }

    let mut endpoint = format!("{}/v1/probe", normalized);
    let mut query_parts = Vec::new();
    let mut unique_ids = Vec::new();
    for raw in provider_ids {
        let trimmed = raw.trim();
        if !trimmed.is_empty() && !unique_ids.iter().any(|x| x == trimmed) {
            unique_ids.push(trimmed.to_string());
        }
    }
    if !unique_ids.is_empty() {
        query_parts.push(format!("providers={}", unique_ids.join(",")));
    }
    if force_refresh {
        query_parts.push("refresh=1".to_string());
    }
    if !query_parts.is_empty() {
        endpoint.push('?');
        endpoint.push_str(&query_parts.join("&"));
    }

    let client = build_client(PROBE_TIMEOUT)?;
    let resp = apply_auth(client.get(&endpoint), &config.token)
        .send()
        .map_err(|e| format!("Remote probe request failed: {}", e))?;
    let status = resp.status();
    if !status.is_success() {
        return Err(format!("Remote host returned HTTP {}", status));
    }

    let payload: RemoteProbeResponse = resp
        .json()
        .map_err(|e| format!("Invalid remote probe response JSON: {}", e))?;

    let mut out = HashMap::new();
    for item in payload.outputs {
        out.insert(item.provider_id.clone(), item);
    }
    Ok(out)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::{Read, Write};
    use std::net::TcpListener;
    use std::thread;

    #[test]
    fn normalize_remote_url_validates_and_trims() {
        assert_eq!(normalize_remote_url("   ").unwrap(), "");
        assert_eq!(
            normalize_remote_url("http://100.64.0.10:6737/").unwrap(),
            "http://100.64.0.10:6737"
        );
        assert_eq!(
            normalize_remote_url(" https://host.tail.ts.net/// ").unwrap(),
            "https://host.tail.ts.net"
        );
        assert!(normalize_remote_url("100.64.0.10:6737").is_err());
        assert!(normalize_remote_url("http://").is_err());
    }

    #[test]
    fn save_and_load_config_round_trip() {
        let dir = std::env::temp_dir().join(format!("cu-remote-test-{}", uuid::Uuid::new_v4()));
        let saved = save_config(&dir, "http://100.64.0.10:6737/", " tok ").unwrap();
        assert_eq!(saved.url, "http://100.64.0.10:6737");
        assert_eq!(saved.token, "tok");

        let loaded = load_config(&dir);
        assert_eq!(loaded, saved);

        let cleared = save_config(&dir, "", "tok").unwrap();
        assert!(!cleared.is_enabled());
        assert_eq!(cleared.token, "");
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn mock_server_health_and_probe_work() {
        let listener = TcpListener::bind("127.0.0.1:0").expect("bind mock listener");
        let addr = listener.local_addr().unwrap();
        let handle = thread::spawn(move || {
            for _ in 0..2 {
                let (mut stream, _) = listener.accept().unwrap();
                let mut buf = [0u8; 2048];
                let n = stream.read(&mut buf).unwrap();
                let req = String::from_utf8_lossy(&buf[..n]);
                assert!(req.contains("Authorization: Bearer my-secret") || req.contains("authorization: Bearer my-secret"));
                let body = if req.starts_with("GET /v1/health ") {
                    r#"{"ok":true,"version":"1.6.1","providers":["claude","opencode-go"],"cachedCount":2,"updatedAtMs":1700000000000}"#
                } else {
                    r#"{"version":"1.6.1","updatedAtMs":1700000000000,"outputs":[{"providerId":"claude","displayName":"Claude","plan":"Max","warning":null,"lines":[{"type":"badge","label":"Status","text":"OK","color":null,"subtitle":null}],"iconUrl":""}]}"#
                };
                let resp = format!(
                    "HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{}",
                    body.len(),
                    body
                );
                stream.write_all(resp.as_bytes()).unwrap();
                stream.flush().unwrap();
            }
        });

        let url = format!("http://{}", addr);
        let health = test_connection(&url, "my-secret").expect("health ok");
        assert!(health.ok);
        assert_eq!(health.cached_count, 2);
        assert_eq!(health.providers, vec!["claude", "opencode-go"]);

        let cfg = RemoteHostConfig {
            url,
            token: "my-secret".to_string(),
        };
        let probes =
            fetch_remote_probes(&cfg, &["claude".to_string()], false).expect("probes ok");
        assert!(probes.contains_key("claude"));
        assert_eq!(probes["claude"].plan.as_deref(), Some("Max"));

        handle.join().unwrap();
    }
}

## CrossUsage 1.6.6

- Removed Classic view and the version-triggered onboarding wizard so Modern view is used everywhere and settings persist across updates.
- Added a startup UTF-8 BOM sanitizer for `settings.json` so external editors or scripts writing BOM headers cannot trigger settings resets.
- Preserved tray navigation and Escape-to-hide behavior directly in Modern view.

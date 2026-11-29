# MyLists For HA 1.2.4

Local shared shopping lists for Home Assistant. First experimental version; not yet tested on a running HA instance.

## Installation / Instalacja
1. Download repository ZIP (Code → Download ZIP).
2. Copy only custom_components/mylists to /config/custom_components/mylists.
3. Restart Home Assistant (after backing up configuration).
4. Settings → Devices & services → Add integration → MyLists For HA.
5. Open the new sidebar panel.

No HACS, YAML, external service or API token required. All authenticated HA users share the lists. Only HA administrators may rename the sidebar. Editing is a UI mode, not a security boundary.

## Usage / Obsługa
Check an item to move it to the top section, in selection order. Uncheck to return to its original catalog position. Add items in either section. Edit enables renaming, deleting with confirmation, moving and managing up to ten tabs. Each tab has independently configurable headings. All screens use one column; desktop width is provisional.

Data is stored in HA's .storage/mylists.data. Do not edit it manually while HA runs. Clients refresh approximately every 2.5 seconds. Sidebar renaming may require browser reload. Existing HA shopping list is untouched.

## Removal / Odinstalowanie
Remove integration from Devices & services, then remove custom_components/mylists and restart HA. Data is intentionally retained in .storage/mylists.data for recovery; after uninstall and backup, delete this file manually only if you explicitly want to erase all lists.

## Status
1.2.4 list row sizing adjustment. HAOS/Container runtime compatibility and mobile UI still require verification. No HACS distribution is claimed yet.

In Edit mode, choose interface language and list size in the right-aligned header. Preferences are local to each browser and HA user. Custom names are not translated automatically.

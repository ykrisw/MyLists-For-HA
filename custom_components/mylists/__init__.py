"""Local shared shopping lists."""
import asyncio
from copy import deepcopy
from pathlib import Path
from uuid import uuid4

import voluptuous as vol
from homeassistant.components import frontend, panel_custom, websocket_api
from homeassistant.components.http import StaticPathConfig
from homeassistant.helpers.storage import Store

DOMAIN = "mylists"
URL = "/mylists"
MODULE = "/mylists_assets/panel.js?v=1.2.0-2"

def new_tab(name, pl=True):
    return {"id": uuid4().hex, "name": name, "buy": "Do kupienia" if pl else "To buy",
            "general": "Lista ogólna" if pl else "General list", "items": [], "queue": []}

async def register_panel(hass, title, replace=False):
    if replace:
        frontend.async_remove_panel(hass, "mylists")
    await panel_custom.async_register_panel(
        hass, "mylists", "mylists-panel", sidebar_title=title,
        sidebar_icon="mdi:cart-outline", module_url=MODULE,
        require_admin=False, trust_external=True)

async def async_setup(hass, config):
    await hass.http.async_register_static_paths([
        StaticPathConfig("/mylists_assets", str(Path(__file__).parent / "frontend"), False)
    ])
    websocket_api.async_register_command(hass, get_data)
    websocket_api.async_register_command(hass, mutate)
    return True

async def async_setup_entry(hass, entry):
    store = Store(hass, 1, "mylists.data")
    data = await store.async_load()
    if data is None:
        pl = hass.config.language.startswith("pl")
        data = {"title": "Moje listy" if pl else "My lists", "revision": 0,
                "tabs": [new_tab("Zakupy" if pl else "Shopping", pl)]}
        await store.async_save(data)
    hass.data[DOMAIN] = {"store": store, "data": data, "lock": asyncio.Lock()}
    await register_panel(hass, data["title"])
    return True

async def async_unload_entry(hass, entry):
    frontend.async_remove_panel(hass, "mylists")
    hass.data.pop(DOMAIN, None)
    return True

@websocket_api.websocket_command({vol.Required("type"): "mylists/get"})
@websocket_api.async_response
async def get_data(hass, connection, msg):
    state = hass.data.get(DOMAIN)
    if not state:
        connection.send_error(msg["id"], "not_loaded", "MyLists is not loaded")
        return
    connection.send_result(msg["id"], state["data"])

def name(value):
    if not isinstance(value, str) or not value.strip() or len(value.strip()) > 120:
        raise ValueError("Name must contain 1–120 characters")
    return value.strip()

def apply(data, op, args):
    if op == "title":
        data["title"] = name(args["name"])
        return
    if op == "add_tab":
        if len(data["tabs"]) >= 10:
            raise ValueError("Maximum 10 tabs")
        data["tabs"].append(new_tab(name(args["name"]), bool(args.get("pl", True))))
        return
    tab = next((t for t in data["tabs"] if t["id"] == args.get("tab")), None)
    if tab is None:
        raise ValueError("Tab not found")
    if op == "delete_tab":
        data["tabs"].remove(tab)
        return
    if op == "move_tab":
        move(data["tabs"], tab, args["direction"])
        return
    if op in ("rename_tab", "buy", "general"):
        tab["name" if op == "rename_tab" else op] = name(args["name"])
        return
    if op == "add":
        item = {"id": uuid4().hex, "name": name(args["name"])}
        tab["items"].append(item)
        if args.get("selected"):
            tab["queue"].append(item["id"])
        return
    item = next((i for i in tab["items"] if i["id"] == args.get("item")), None)
    if item is None:
        raise ValueError("Item not found")
    uid = item["id"]
    if op == "toggle":
        if bool(args["selected"]) and uid not in tab["queue"]:
            tab["queue"].append(uid)
        elif not args["selected"] and uid in tab["queue"]:
            tab["queue"].remove(uid)
    elif op == "rename":
        item["name"] = name(args["name"])
    elif op == "delete":
        tab["items"].remove(item)
        if uid in tab["queue"]:
            tab["queue"].remove(uid)
    elif op == "move":
        if uid in tab["queue"]:
            move(tab["queue"], uid, args["direction"])
        else:
            visible = [i for i in tab["items"] if i["id"] not in tab["queue"]]
            idx = visible.index(item)
            target = idx + direction(args["direction"])
            if 0 <= target < len(visible):
                a, b = tab["items"].index(item), tab["items"].index(visible[target])
                tab["items"][a], tab["items"][b] = tab["items"][b], tab["items"][a]
    else:
        raise ValueError("Unknown operation")

def direction(value):
    if value not in (-1, 1):
        raise ValueError("Invalid direction")
    return value

def move(items, item, value):
    index = items.index(item)
    target = index + direction(value)
    if 0 <= target < len(items):
        items[index], items[target] = items[target], items[index]

@websocket_api.websocket_command({
    vol.Required("type"): "mylists/mutate",
    vol.Required("op"): str,
    vol.Required("args"): dict,
})
@websocket_api.async_response
async def mutate(hass, connection, msg):
    state = hass.data.get(DOMAIN)
    if not state:
        connection.send_error(msg["id"], "not_loaded", "MyLists is not loaded")
        return
    if msg["op"] == "title" and not connection.user.is_admin:
        connection.send_error(msg["id"], "unauthorized", "Only an administrator can rename the sidebar")
        return
    async with state["lock"]:
        data = deepcopy(state["data"])
        try:
            apply(data, msg["op"], msg["args"])
        except (ValueError, KeyError, TypeError) as err:
            connection.send_error(msg["id"], "invalid_operation", str(err))
            return
        data["revision"] += 1
        await state["store"].async_save(data)
        state["data"] = data
        if msg["op"] == "title":
            await register_panel(hass, data["title"], True)
        connection.send_result(msg["id"], data)

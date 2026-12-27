# tiktok-live-ngrok

A lightweight Node.js bridge that connects **TikTok Live** streams to **Roblox** experiences via `ngrok` polling, powered by [`tiktok-live-connector`](https://github.com/zerodytrash/TikTok-Live-Connector).

## Repository Structure

```text
tiktok-live-ngrok/
├── bin/
│   ├── index.js        # Express + TikTokLiveConnection bridge server
│   └── package.json    # Node.js dependencies
├── RobloxStream.rbxm   # Roblox ModuleScript bundle (HS, Options, RobloxStream)
└── readme.md
```

## Prerequisites

- [Node.js](https://nodejs.org/) (v18+ recommended)
- [pnpm](https://pnpm.io/) (or npm)
- [ngrok](https://ngrok.com/) CLI with a free account and authtoken configured
- Roblox Studio with **Allow HTTP Requests** enabled (`Game Settings > Security`)

## Setup

### 1. Start the Node.js Bridge

```bash
cd bin
pnpm install
node index.js
```

You should see:
```text
TikTok-Roblox bridge running on port 3000
```

### 2. Expose Port 3000 with ngrok

In a second terminal window:

```bash
ngrok http 3000
```

Copy the generated `https://...ngrok-free.dev` forwarding URL (or your free static domain from the ngrok dashboard).

> **Note:** On the ngrok Free plan, custom subdomains require a paid plan. Omit `--url` or use your account's assigned free static domain.

### 3. Configure Roblox

1. Drag `RobloxStream.rbxm` into **ServerStorage** in Roblox Studio.
2. Open `ServerStorage.RobloxStream` and set `BASE_URL` to your ngrok `https://` URL (no trailing slash).
3. Create a Script in **ServerScriptService**:

```lua
local stream = require(game.ServerStorage.RobloxStream)
stream:ServerTimeout(3)

local live = stream.RobloxConnection("tiktok_username")

live:Connect(stream.Events.Chat, function(e)
	local isMod = table.find(e.flags or {}, stream.Flags.Moderator) ~= nil
	local name = e.nickname or e.user or "Unknown"
	local msg = e.comment or ""
	print(name .. " said: " .. msg .. (isMod and " [MOD]" or ""))
end)

live:Connect(stream.Events.Donation, function(e)
	local name = e.nickname or e.user or "Unknown"
	print(name .. " sent " .. tostring(e.repeatCount or 1) .. "x " .. tostring(e.giftName or "Gift"))
end)

live:Connect(stream.Events.Joined, function(e)
	local name = e.nickname or e.user or "Unknown"
	print(name .. " joined the live!")
end)

live:Connect(stream.Events.Member, function(e)
	local name = e.nickname or e.user or "Unknown"
	print(name .. " subscribed!")
end)

live:Login()
```

## Events & Flags Reference

Both `bin/index.js` and `ServerStorage.RobloxStream.Options` must use matching IDs:

| Event | ID | Description |
| :--- | :--- | :--- |
| `Chat` | `_0x12981723` | Viewer chat message (`user`, `nickname`, `comment`, `flags`) |
| `Donation` | `_0x09129101` | Gift sent (`user`, `nickname`, `giftName`, `diamondCount`, `repeatCount`, `flags`) |
| `Member` | `_0x10212191` | New subscriber (`user`, `nickname`, `flags`) |
| `Joined` | `_0x22048102` | Viewer joined the stream (`user`, `nickname`, `flags`) |
| `Left` | `_0x33059213` | Reserved (not emitted automatically by TikTok webcast) |

| Flag | ID |
| :--- | :--- |
| `Moderator` | `_0xF001` |
| `Donator` | `_0xF002` |
| `Member` | `_0xF003` |
| `VIP` | `_0xF004` |
| `Guest` | `_0xF005` |
| `Host` | `_0xF006` |

## API Endpoints

- `POST /connect` — Body: `{ "username": "tiktok_username" }`
- `GET /poll/:username` — Returns queued events as JSON and clears the queue

## License

MIT — [SkunkPlatform](https://skunkplatform.netlify.app)

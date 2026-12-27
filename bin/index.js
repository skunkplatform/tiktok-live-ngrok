const express = require('express');
const { TikTokLiveConnection, WebcastEvent } = require('tiktok-live-connector');

const app = express();
app.use(express.json());

// Must match Options.lua in Roblox
const EVENTS = {
    Chat: '_0x12981723',
    Donation: '_0x09129101',
    Member: '_0x10212191',
    Joined: '_0x22048102',
    Left: '_0x33059213'
};

const FLAGS = {
    Moderator: '_0xF001',
    Donator: '_0xF002',
    Member: '_0xF003',
    VIP: '_0xF004',
    Guest: '_0xF005',
    Host: '_0xF006'
};

const sessions = {};
const recentIds = new Set();

function getOrCreateSession(username) {
    const key = username.toLowerCase();
    if (!sessions[key]) {
        sessions[key] = {
            connection: null,
            queue: [],
            connected: false
        };
    }
    return sessions[key];
}

function getFlags(data, user, hostUsername) {
    const flags = [];
    const uniqueId = user.uniqueId || data.uniqueId || '';

    if (uniqueId && hostUsername && uniqueId.toLowerCase() === hostUsername.toLowerCase()) {
        flags.push(FLAGS.Host);
    }
    if (data.isModerator || user.isModerator) flags.push(FLAGS.Moderator);
    if (data.isSubscriber || user.isSubscriber) flags.push(FLAGS.Member);
    if ((data.topGifterRank && data.topGifterRank > 0) || (user.topGifterRank && user.topGifterRank > 0)) {
        flags.push(FLAGS.Donator);
    }
    if (data.followRole === 2 || user.followRole === 2) flags.push(FLAGS.VIP);
    if (flags.length === 0) flags.push(FLAGS.Guest);

    return flags;
}

function extractUser(data) {
    return data.user || data;
}

app.post('/connect', async (req, res) => {
    const { username } = req.body;
    if (!username) return res.status(400).json({ error: 'Missing username' });

    const session = getOrCreateSession(username);
    if (session.connected) {
        return res.json({ status: 'already_connected' });
    }

    const tiktok = new TikTokLiveConnection(username);
    session.connection = tiktok;

    // Chat
    tiktok.on(WebcastEvent.CHAT, (data) => {
        const msgId = data.common?.msgId || data.msgId;
        if (msgId) {
            if (recentIds.has(msgId)) return;
            recentIds.add(msgId);
            setTimeout(() => recentIds.delete(msgId), 15000);
        }

        const user = extractUser(data);
        const comment = data.comment || data.content || '';
        const nickname = user.nickname || data.nickname || user.uniqueId || 'Unknown';

        session.queue.push({
            event: EVENTS.Chat,
            data: {
                user: user.uniqueId || data.uniqueId || '',
                nickname,
                comment,
                flags: getFlags(data, user, username)
            }
        });
    });

    // Gift / Donation
    tiktok.on(WebcastEvent.GIFT, (data) => {
        if (data.giftType === 1 && !data.repeatEnd) return;
        const user = extractUser(data);
        const nickname = user.nickname || data.nickname || user.uniqueId || 'Unknown';

        console.log(`[GIFT] ${nickname} sent ${data.repeatCount || 1}x ${data.giftName || 'Gift'}`);

        session.queue.push({
            event: EVENTS.Donation,
            data: {
                user: user.uniqueId || data.uniqueId || '',
                nickname,
                giftName: data.giftName || 'Gift',
                diamondCount: data.diamondCount || 0,
                repeatCount: data.repeatCount || 1,
                flags: getFlags(data, user, username)
            }
        });
    });

    // Viewer Joined
    tiktok.on(WebcastEvent.MEMBER, (data) => {
        const user = extractUser(data);
        session.queue.push({
            event: EVENTS.Joined,
            data: {
                user: user.uniqueId || data.uniqueId || '',
                nickname: user.nickname || data.nickname || '',
                flags: getFlags(data, user, username)
            }
        });
    });

    // New Subscriber / Member
    tiktok.on(WebcastEvent.SUBSCRIBE, (data) => {
        const user = extractUser(data);
        session.queue.push({
            event: EVENTS.Member,
            data: {
                user: user.uniqueId || data.uniqueId || '',
                nickname: user.nickname || data.nickname || '',
                flags: getFlags(data, user, username)
            }
        });
    });

    tiktok.on('streamEnd', () => {
        console.log(`[END] Stream ended for ${username}`);
        session.connected = false;
    });

    try {
        const state = await tiktok.connect();
        session.connected = true;
        console.log(`[OK] Connected to ${username} (roomId: ${state.roomId})`);
        res.json({ status: 'connected', roomId: state.roomId });
    } catch (err) {
        session.connected = false;
        console.error(`[ERR] Failed to connect to ${username}:`, err.message);
        res.status(500).json({ error: err.message });
    }
});

// Roblox Polling Endpoint
app.get('/poll/:username', (req, res) => {
    const session = sessions[req.params.username.toLowerCase()];
    if (!session) return res.json([]);

    const eventsToSend = session.queue.splice(0, session.queue.length);
    res.json(eventsToSend);
});

const PORT = 3000;
app.listen(PORT, () => console.log(`TikTok-Roblox bridge running on port ${PORT}`));

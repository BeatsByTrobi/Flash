'use strict';
// Roblox: officiële (publieke) web-API's. Inventory via de legacy inventory-API (alleen als de
// inventory van de speler openbaar is) en optioneel via Open Cloud met een API-sleutel.
const http = require('../core/http');
const config = require('../core/config');

const CACHE = 60 * 1000;

async function resolveUser(input) {
  if (/^\d+$/.test(input)) return Number(input);
  const res = await http.request('https://users.roblox.com/v1/usernames/users', {
    method: 'POST', body: { usernames: [input], excludeBannedUsers: false }, cacheMs: CACHE,
  });
  return res.data?.[0]?.id || null;
}

const safe = (p) => p.catch(() => null);

async function profile(id) {
  const [user, friends, followers, followings, headshot, presence, groups] = await Promise.all([
    http.request(`https://users.roblox.com/v1/users/${id}`, { cacheMs: CACHE }),
    safe(http.request(`https://friends.roblox.com/v1/users/${id}/friends/count`, { cacheMs: CACHE })),
    safe(http.request(`https://friends.roblox.com/v1/users/${id}/followers/count`, { cacheMs: CACHE })),
    safe(http.request(`https://friends.roblox.com/v1/users/${id}/followings/count`, { cacheMs: CACHE })),
    safe(http.request(`https://thumbnails.roblox.com/v1/users/avatar-headshot?userIds=${id}&size=420x420&format=Png&isCircular=false`, { cacheMs: CACHE })),
    safe(http.request('https://presence.roblox.com/v1/presence/users', { method: 'POST', body: { userIds: [id] } })),
    safe(http.request(`https://groups.roblox.com/v2/users/${id}/groups/roles`, { cacheMs: CACHE })),
  ]);
  return {
    user,
    friends: friends?.count,
    followers: followers?.count,
    followings: followings?.count,
    headshot: headshot?.data?.[0]?.imageUrl || null,
    presence: presence?.userPresences?.[0] || null,
    groupCount: groups?.data?.length ?? null,
  };
}

async function avatar(id) {
  const [img, wearing] = await Promise.all([
    http.request(`https://thumbnails.roblox.com/v1/users/avatar?userIds=${id}&size=720x720&format=Png&isCircular=false`, { cacheMs: CACHE }),
    safe(http.request(`https://avatar.roblox.com/v1/users/${id}/avatar`, { cacheMs: CACHE })),
  ]);
  return { image: img.data?.[0]?.imageUrl || null, assets: wearing?.assets || [], type: wearing?.playerAvatarType, emotes: wearing?.emotes || [] };
}

async function canViewInventory(id) {
  const res = await safe(http.request(`https://inventory.roblox.com/v1/users/${id}/can-view-inventory`, { cacheMs: CACHE }));
  return res?.canView ?? null;
}

/** Limiteds/collectibles met recente gemiddelde prijs (RAP). */
async function collectibles(id) {
  const res = await http.request(`https://inventory.roblox.com/v1/users/${id}/assets/collectibles?limit=100&sortOrder=Desc`, { cacheMs: CACHE });
  return res.data || [];
}

// Roblox asset-type ID's (https://create.roblox.com/docs/reference/engine/enums/AssetType)
const ASSET_TYPES = { hats: 8, faces: 18, gear: 19, shirts: 11, pants: 12, tshirts: 2, hair: 41, emotes: 61, bundles: 0 };

/** Items van een categorie. Probeert eerst de legacy API, daarna Open Cloud als er een sleutel is. */
async function inventory(id, category) {
  const typeId = ASSET_TYPES[category];
  try {
    const res = await http.request(`https://inventory.roblox.com/v2/users/${id}/inventory/${typeId}?limit=25&sortOrder=Desc`, { cacheMs: CACHE });
    return { source: 'legacy', items: (res.data || []).map((a) => ({ id: a.assetId, name: a.assetName })) };
  } catch (e) {
    if (!config.apis?.robloxOpenCloudKey) throw e;
    const res = await http.request(`https://apis.roblox.com/cloud/v2/users/${id}/inventory-items?maxPageSize=25`, {
      headers: { 'x-api-key': config.apis.robloxOpenCloudKey }, cacheMs: CACHE,
    });
    return {
      source: 'opencloud',
      items: (res.inventoryItems || []).filter((i) => i.assetDetails).map((i) => ({ id: i.assetDetails.assetId, name: `${i.assetDetails.inventoryItemAssetType || 'Asset'} #${i.assetDetails.assetId}` })),
    };
  }
}

async function groups(id) {
  const res = await http.request(`https://groups.roblox.com/v2/users/${id}/groups/roles`, { cacheMs: CACHE });
  return res.data || [];
}

async function badges(id) {
  const res = await http.request(`https://badges.roblox.com/v1/users/${id}/badges?limit=25&sortOrder=Desc`, { cacheMs: CACHE });
  return res.data || [];
}

async function game(placeId) {
  const uni = await http.request(`https://apis.roblox.com/universes/v1/places/${placeId}/universe`, { cacheMs: CACHE });
  const universeId = uni.universeId;
  if (!universeId) return null;
  const [info, votes, icon] = await Promise.all([
    http.request(`https://games.roblox.com/v1/games?universeIds=${universeId}`, { cacheMs: CACHE }),
    safe(http.request(`https://games.roblox.com/v1/games/votes?universeIds=${universeId}`, { cacheMs: CACHE })),
    safe(http.request(`https://thumbnails.roblox.com/v1/games/icons?universeIds=${universeId}&size=512x512&format=Png&isCircular=false`, { cacheMs: CACHE })),
  ]);
  return { ...info.data?.[0], votes: votes?.data?.[0], icon: icon?.data?.[0]?.imageUrl || null, placeId };
}

module.exports = { resolveUser, profile, avatar, canViewInventory, collectibles, inventory, groups, badges, game, ASSET_TYPES };

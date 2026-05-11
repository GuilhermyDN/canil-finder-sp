// Roda dentro de instagram.com — tem acesso aos cookies e headers autenticados

async function searchInstagramInternal(query) {
  try {
    const url = `https://www.instagram.com/web/search/topsearch/?context=blended&query=${encodeURIComponent(query)}&rank_token=0&count=10`;
    const res = await fetch(url, {
      headers: {
        'X-IG-App-ID': '936619743392459',
        'X-Requested-With': 'XMLHttpRequest',
        'Accept': '*/*',
      },
      credentials: 'include'
    });

    if (!res.ok) return [];
    const data = await res.json();

    const keywords = ['canil','criador','filhote','golden','labrador','bulldog','poodle','shih','cachorro','dog','breed','kennel','pet','raça'];

    const leads = [];
    const users = data.users || [];

    users.forEach(item => {
      const u = item.user;
      if (!u) return;
      const combined = (u.full_name + ' ' + (u.biography || '') + ' ' + u.username).toLowerCase();
      const isRelevant = keywords.some(k => combined.includes(k));
      if (!isRelevant) return;

      leads.push({
        username: u.username,
        fullName: u.full_name || u.username,
        bio: u.biography || '',
        followers: u.follower_count || 0,
        isVerified: u.is_verified || false,
        instagram: `https://www.instagram.com/${u.username}/`,
        quality: (u.follower_count > 500 || u.is_verified) ? 'alto' : 'medio'
      });
    });

    return leads;
  } catch (e) {
    return [];
  }
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg.type === 'SEARCH') {
    searchInstagramInternal(msg.query).then(leads => sendResponse({ leads }));
    return true; // async
  }
});

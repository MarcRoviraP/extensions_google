// background.js

let activePolls = {}; // tabId -> intervalId
let isEnabled = true;
let lastToken = null;

chrome.storage.local.get(['isEnabled'], (res) => {
  isEnabled = res.isEnabled !== false;
});

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && changes.isEnabled !== undefined) {
    isEnabled = changes.isEnabled.newValue;
    if (!isEnabled) {
      // Clear all active polls when disabled
      Object.values(activePolls).forEach(intervalId => clearInterval(intervalId));
      activePolls = {};
    }
  }
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (!isEnabled) return false;
  if (message.action === 'generate_tempmail') {
    const tabId = sender.tab ? sender.tab.id : 'popup';
    handleGenerateTempmail(tabId)
      .then(res => sendResponse(res))
      .catch(err => sendResponse({ success: false, error: err.message }));
    return true; // Keep message channel open for async response
  }
  if (message.action === 'check_inbox') {
    handleCheckInbox()
      .then(res => sendResponse(res))
      .catch(err => sendResponse({ success: false, error: err.message }));
    return true;
  }
});

async function handleGenerateTempmail(tabId) {
  try {
    // 1. Get Domains
    const domRes = await fetch('https://api.mail.tm/domains');
    const domData = await domRes.json();
    if (!domData['hydra:member'] || domData['hydra:member'].length === 0) {
      throw new Error('No hay dominios');
    }
    const domain = domData['hydra:member'][0].domain;

    // 2. Create Account
    const randomStr = Math.random().toString(36).substring(2, 10);
    const email = `${randomStr}@${domain}`;
    const password = `${randomStr}123!`;
    
    const accRes = await fetch('https://api.mail.tm/accounts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ address: email, password })
    });
    if (!accRes.ok) throw new Error('Error al crear email');

    // 3. Get Token
    const tokenRes = await fetch('https://api.mail.tm/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ address: email, password })
    });
    const { token: mailToken } = await tokenRes.json();
    if (!mailToken) throw new Error('Error obteniendo token del correo');

    lastToken = mailToken; // Save token for manual inbox check

    // Clear existing poll for this tab if any
    if (activePolls[tabId]) clearInterval(activePolls[tabId]);

    // 4. Poll for Email
    startEmailPolling(tabId, mailToken);

    return { success: true, email, password };
  } catch (error) {
    return { success: false, error: error.message };
  }
}

function startEmailPolling(tabId, token) {
  let processedMessageIds = new Set();
  
  const pollInterval = setInterval(async () => {
    try {
      const msgRes = await fetch('https://api.mail.tm/messages', {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (!msgRes.ok) return;

      const msgData = await msgRes.json();
      const messages = msgData['hydra:member'] || [];

      for (const msg of messages) {
        if (!processedMessageIds.has(msg.id)) {
          processedMessageIds.add(msg.id);
          
          // Fetch full message details
          const msgDetailRes = await fetch(`https://api.mail.tm/messages/${msg.id}`, {
            headers: { 'Authorization': `Bearer ${token}` }
          });
          if (msgDetailRes.ok) {
            const msgDetail = await msgDetailRes.json();
            
            // Send to active tab so user sees it regardless of navigation
            chrome.tabs.query({active: true, currentWindow: true}, function(tabs) {
              if (tabs[0]) {
                chrome.tabs.sendMessage(tabs[0].id, {
                  action: 'email_received',
                  data: msgDetail
                }).catch(e => { /* Ignore errors */ });
              }
            });
          }
        }
      }
    } catch (e) {
      console.error('Error polling emails:', e);
    }
  }, 5000); // Poll every 5 seconds

  activePolls[tabId] = pollInterval;

  // Cleanup after 10 minutes to avoid memory leaks if user forgets
  setTimeout(() => {
    clearInterval(pollInterval);
    delete activePolls[tabId];
  }, 10 * 60 * 1000);
}

async function handleCheckInbox() {
  if (!lastToken) return { success: false, error: 'No hay buzón activo. Genera un email primero.' };
  
  try {
    const msgRes = await fetch('https://api.mail.tm/messages', {
      headers: { 'Authorization': `Bearer ${lastToken}` }
    });
    if (!msgRes.ok) throw new Error('Error al conectar con la bandeja');

    const msgData = await msgRes.json();
    const messages = msgData['hydra:member'] || [];

    // Fetch details for up to the first 5 messages
    const details = [];
    for (const msg of messages.slice(0, 5)) {
      const msgDetailRes = await fetch(`https://api.mail.tm/messages/${msg.id}`, {
        headers: { 'Authorization': `Bearer ${lastToken}` }
      });
      if (msgDetailRes.ok) {
         details.push(await msgDetailRes.json());
      }
    }

    return { success: true, messages: details };
  } catch (error) {
    return { success: false, error: error.message };
  }
}


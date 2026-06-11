document.addEventListener('DOMContentLoaded', () => {
  const btn = document.getElementById('toggleBtn');
  
  chrome.storage.local.get(['isEnabled'], (res) => {
    // Default to true if not set
    const isEnabled = res.isEnabled !== false;
    updateUI(isEnabled);
  });

  btn.addEventListener('click', () => {
    chrome.storage.local.get(['isEnabled'], (res) => {
      const newState = res.isEnabled === false ? true : false;
      chrome.storage.local.set({ isEnabled: newState }, () => {
        updateUI(newState);
      });
    });
  });

  function updateUI(isEnabled) {
    if (isEnabled) {
      btn.textContent = 'Estado: ACTIVO';
      btn.className = 'toggle on';
    } else {
      btn.textContent = 'Estado: INACTIVO';
      btn.className = 'toggle off';
    }
  }
});

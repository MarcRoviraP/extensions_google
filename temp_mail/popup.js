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

  const manualBtn = document.getElementById('manualBtn');
  const manualMsg = document.getElementById('manualMsg');

  manualBtn.addEventListener('click', () => {
    manualBtn.disabled = true;
    manualBtn.textContent = 'Generando...';
    manualMsg.textContent = '';
    
    chrome.runtime.sendMessage({ action: 'generate_tempmail' }, (response) => {
      manualBtn.disabled = false;
      manualBtn.textContent = 'Generar Email (Copiar)';
      
      if (response && response.success) {
        navigator.clipboard.writeText(response.email).then(() => {
          manualMsg.style.color = '#10b981';
          manualMsg.textContent = '¡Copiado: ' + response.email + '!';
        }).catch(err => {
          manualMsg.style.color = '#ef4444';
          manualMsg.textContent = 'Error al copiar al portapapeles';
        });
      } else {
        manualMsg.style.color = '#ef4444';
        manualMsg.textContent = 'Error: ' + (response?.error || 'Desconocido');
      }
    });
  });

  const inboxBtn = document.getElementById('inboxBtn');
  const inboxMsg = document.getElementById('inboxMsg');
  const inboxList = document.getElementById('inboxList');

  inboxBtn.addEventListener('click', () => {
    inboxBtn.disabled = true;
    inboxBtn.textContent = 'Cargando...';
    inboxMsg.textContent = '';
    inboxList.style.display = 'none';
    inboxList.innerHTML = '';
    
    chrome.runtime.sendMessage({ action: 'check_inbox' }, (response) => {
      inboxBtn.disabled = false;
      inboxBtn.textContent = 'Ver Bandeja';
      
      if (response && response.success) {
        if (response.messages.length === 0) {
          inboxMsg.style.color = '#6b7280';
          inboxMsg.textContent = 'Bandeja vacía.';
        } else {
          inboxList.style.display = 'block';
          response.messages.forEach(msg => {
            const div = document.createElement('div');
            div.style.borderBottom = '1px solid #e5e7eb';
            div.style.paddingBottom = '8px';
            div.style.marginBottom = '8px';
            
            const from = document.createElement('strong');
            from.textContent = msg.from.address || 'Desconocido';
            from.style.display = 'block';
            
            const subject = document.createElement('span');
            subject.textContent = msg.subject || 'Sin Asunto';
            subject.style.display = 'block';
            subject.style.color = '#4b5563';

            const snippet = document.createElement('div');
            snippet.textContent = (msg.intro || '').substring(0, 50) + '...';
            snippet.style.color = '#9ca3af';
            snippet.style.marginTop = '4px';

            div.appendChild(from);
            div.appendChild(subject);
            div.appendChild(snippet);
            inboxList.appendChild(div);
          });
        }
      } else {
        inboxMsg.style.color = '#ef4444';
        inboxMsg.textContent = 'Error: ' + (response?.error || 'Desconocido');
      }
    });
  });
});

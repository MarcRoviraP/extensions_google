// content.js
let isEnabled = true;

function injectTempMailButtons() {
  if (!isEnabled) return;
  const passwordInputs = document.querySelectorAll('input[type="password"]');
  
  passwordInputs.forEach(input => {
    if (input.dataset.tempmailInjected) return;
    input.dataset.tempmailInjected = 'true';

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'tempmail-autofill-btn';
    btn.innerHTML = '✉️';
    btn.title = 'Generar TempMail y Contraseña';
    
    // Insert button after input
    input.parentNode.insertBefore(btn, input.nextSibling);

    btn.addEventListener('click', (e) => {
      e.preventDefault();
      btn.innerHTML = '⏳';
      btn.disabled = true;

      try {
        chrome.runtime.sendMessage({ action: 'generate_tempmail' }, (response) => {
          if (chrome.runtime.lastError) {
            btn.innerHTML = '❌';
            setTimeout(() => { btn.innerHTML = '✉️'; btn.disabled = false; }, 3000);
            showNotification(`Error: ${chrome.runtime.lastError.message}. Recarga la página si persiste.`);
            return;
          }

          if (response && response.success) {
            const email = response.email;
            const password = `A${email}1`;
            
            const form = input.closest('form');
            
            // Fill all password inputs in the same form (to handle confirm password)
            const allPasswordInputs = form ? form.querySelectorAll('input[type="password"]') : document.querySelectorAll('input[type="password"]');
            allPasswordInputs.forEach(pwInput => {
              pwInput.value = password;
              pwInput.dispatchEvent(new Event('input', { bubbles: true }));
              pwInput.dispatchEvent(new Event('change', { bubbles: true }));
            });

            // Find email input using better selectors
            const emailSelectors = [
              'input[type="email"]',
              'input[name*="email" i]',
              'input[id*="email" i]',
              'input[name*="user" i]',
              'input[id*="user" i]',
              'input[name*="login" i]',
              'input[id*="login" i]'
            ].join(', ');
            
            let emailInput = null;
            if (form) {
              emailInput = form.querySelector(emailSelectors);
            }
            if (!emailInput) {
              emailInput = document.querySelector(emailSelectors);
            }
            
            if (emailInput) {
              emailInput.value = email;
              emailInput.dispatchEvent(new Event('input', { bubbles: true }));
              emailInput.dispatchEvent(new Event('change', { bubbles: true }));
              showNotification(`Email generado: ${email}`);
            } else {
              navigator.clipboard.writeText(email);
              showNotification(`Email no encontrado. Copiado al portapapeles: ${email}`);
            }

            btn.innerHTML = '✅';
            setTimeout(() => { btn.innerHTML = '✉️'; btn.disabled = false; }, 3000);
          } else {
            btn.innerHTML = '❌';
            setTimeout(() => { btn.innerHTML = '✉️'; btn.disabled = false; }, 3000);
            showNotification(`Error: ${response?.error || 'Desconocido'}`);
          }
        });
      } catch (err) {
        btn.innerHTML = '❌';
        setTimeout(() => { btn.innerHTML = '✉️'; btn.disabled = false; }, 3000);
        if (err.message.includes('Extension context invalidated')) {
          showNotification('La extensión se ha actualizado. Por favor, recarga esta página (F5).');
        } else {
          showNotification(`Error inesperado: ${err.message}`);
        }
      }
    });
  });
}

const observer = new MutationObserver(injectTempMailButtons);

chrome.storage.local.get(['isEnabled'], (res) => {
  isEnabled = res.isEnabled !== false;
  if (isEnabled) {
    observer.observe(document.body, { childList: true, subtree: true });
    injectTempMailButtons();
  }
});

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && changes.isEnabled !== undefined) {
    isEnabled = changes.isEnabled.newValue;
    if (isEnabled) {
      observer.observe(document.body, { childList: true, subtree: true });
      injectTempMailButtons();
    } else {
      observer.disconnect();
      document.querySelectorAll('.tempmail-autofill-btn').forEach(btn => btn.remove());
      document.querySelectorAll('input[data-tempmail-injected]').forEach(input => {
        delete input.dataset.tempmailInjected;
      });
    }
  }
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (!isEnabled) return;
  if (message.action === 'email_received') {
    showEmailDialog(message.data);
  } else if (message.action === 'show_inbox') {
    showInboxDialog(message.messages);
  }
});

function showNotification(text) {
  const notif = document.createElement('div');
  notif.className = 'tempmail-notification';
  notif.innerText = text;
  document.body.appendChild(notif);
  
  setTimeout(() => notif.remove(), 4000);
}

function showEmailDialog(emailData) {
  const overlay = document.createElement('div');
  overlay.className = 'tempmail-dialog-overlay';

  // Bloquear eventos para que no suban al DOM de la página (evita conflictos con React/Radix de Felo)
  const stopEvents = (e) => e.stopPropagation();
  overlay.addEventListener('click', stopEvents);
  overlay.addEventListener('mousedown', stopEvents);
  overlay.addEventListener('mouseup', stopEvents);
  overlay.addEventListener('pointerdown', stopEvents);
  overlay.addEventListener('pointerup', stopEvents);

  const dialog = document.createElement('div');
  dialog.className = 'tempmail-dialog';

  const title = document.createElement('h3');
  title.innerText = 'Nuevo Email Recibido';

  const content = document.createElement('div');
  content.className = 'tempmail-dialog-content';
  
  let htmlContent = emailData.html;
  if (Array.isArray(htmlContent)) htmlContent = htmlContent.join('\n');
  
  if (htmlContent) {
    const iframe = document.createElement('iframe');
    iframe.srcdoc = htmlContent;
    content.appendChild(iframe);
  } else {
    let textContent = emailData.text || emailData.intro || 'Sin contenido';
    if (Array.isArray(textContent)) textContent = textContent.join('\n');
    content.innerText = textContent;
  }

  const rawTextForCode = String(emailData.text || htmlContent || emailData.intro || '');
  const codeMatch = rawTextForCode.match(/\b\d{4,6}\b/);
  
  const actions = document.createElement('div');
  actions.className = 'tempmail-dialog-actions';

  if (codeMatch) {
    const codeBtn = document.createElement('button');
    codeBtn.innerText = `Copiar Código: ${codeMatch[0]}`;
    codeBtn.onclick = () => {
      navigator.clipboard.writeText(codeMatch[0]);
      codeBtn.innerText = 'Copiado!';
    };
    actions.appendChild(codeBtn);
  }

  const closeBtn = document.createElement('button');
  closeBtn.innerText = 'Cerrar';
  closeBtn.onclick = () => overlay.remove();
  actions.appendChild(closeBtn);

  dialog.appendChild(title);
  dialog.appendChild(content);
  dialog.appendChild(actions);
  overlay.appendChild(dialog);
  document.body.appendChild(overlay);
}

function showInboxDialog(messages) {
  const overlay = document.createElement('div');
  overlay.className = 'tempmail-dialog-overlay';

  // Bloquear eventos para que no suban al DOM de la página (evita conflictos con React/Radix de Felo)
  const stopEvents = (e) => e.stopPropagation();
  overlay.addEventListener('click', stopEvents);
  overlay.addEventListener('mousedown', stopEvents);
  overlay.addEventListener('mouseup', stopEvents);
  overlay.addEventListener('pointerdown', stopEvents);
  overlay.addEventListener('pointerup', stopEvents);

  const dialog = document.createElement('div');
  dialog.className = 'tempmail-dialog';

  const title = document.createElement('h3');
  title.innerText = 'Bandeja de Entrada';

  const content = document.createElement('div');
  content.className = 'tempmail-dialog-content';
  
  messages.forEach(msg => {
    const div = document.createElement('div');
    div.style.borderBottom = '1px solid #e5e7eb';
    div.style.padding = '8px';
    div.style.marginBottom = '8px';
    div.style.cursor = 'pointer';
    div.style.background = '#ffffff';
    div.style.borderRadius = '4px';
    div.style.transition = 'background 0.2s';
    div.onmouseenter = () => div.style.background = '#f3f4f6';
    div.onmouseleave = () => div.style.background = '#ffffff';
    
    div.onclick = () => {
      overlay.remove();
      showEmailDialog(msg);
    };
    
    const from = document.createElement('strong');
    from.textContent = msg.from.address || 'Desconocido';
    from.style.display = 'block';
    
    const subject = document.createElement('span');
    subject.textContent = msg.subject || 'Sin Asunto';
    subject.style.display = 'block';
    subject.style.color = '#4b5563';
    subject.style.fontWeight = 'bold';
    subject.style.marginTop = '4px';

    const snippet = document.createElement('div');
    snippet.textContent = msg.text || msg.intro || '';
    snippet.style.color = '#6b7280';
    snippet.style.marginTop = '8px';
    snippet.style.fontSize = '12px';
    snippet.style.whiteSpace = 'pre-wrap';

    div.appendChild(from);
    div.appendChild(subject);
    div.appendChild(snippet);
    content.appendChild(div);
  });

  const actions = document.createElement('div');
  actions.className = 'tempmail-dialog-actions';

  const closeBtn = document.createElement('button');
  closeBtn.innerText = 'Cerrar';
  closeBtn.onclick = () => overlay.remove();
  actions.appendChild(closeBtn);

  dialog.appendChild(title);
  dialog.appendChild(content);
  dialog.appendChild(actions);
  overlay.appendChild(dialog);
  document.body.appendChild(overlay);
}

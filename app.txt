(() => {
  const $ = (selector) => document.querySelector(selector);
  const els = {
    loginScreen: $('#loginScreen'), loginForm: $('#loginForm'), passwordInput: $('#passwordInput'), loginError: $('#loginError'),
    sidebar: $('#sidebar'), sidebarScrim: $('#sidebarScrim'), openSidebar: $('#openSidebar'), closeSidebar: $('#closeSidebar'),
    appShell: $('#appShell'), newChatBtn: $('#newChatBtn'), newChatTopBtn: $('#newChatTopBtn'), conversationList: $('#conversationList'),
    clearHistoryBtn: $('#clearHistoryBtn'), allChatsBtn: $('#allChatsBtn'), savedChatsBtn: $('#savedChatsBtn'), themeBtn: $('#themeBtn'),
    helpBtn: $('#helpBtn'), helpDialog: $('#helpDialog'), closeHelp: $('#closeHelp'), logoutBtn: $('#logoutBtn'), connectionStatus: $('#connectionStatus'),
    welcomeView: $('#welcomeView'), messages: $('#messages'), chatArea: $('#chatArea'), topbarTitle: $('#topbarTitle'),
    messageInput: $('#messageInput'), sendBtn: $('#sendBtn'), attachBtn: $('#attachBtn'), fileInput: $('#fileInput'),
    attachmentPreview: $('#attachmentPreview'), webSearchBtn: $('#webSearchBtn'), deepResearchBtn: $('#deepResearchBtn'),
    imageGenBtn: $('#imageGenBtn'), micBtn: $('#micBtn'), modelSelect: $('#modelSelect'), toast: $('#toast')
  };

  const STORAGE_KEY = 'nova_conversations_v1';
  const THEME_KEY = 'nova_theme_v1';
  let config = { requiresPassword: false, apiReady: false };
  let conversations = loadConversations();
  let currentId = null;
  let pendingFiles = [];
  let sending = false;
  let webSearch = false;
  let deepResearch = false;
  let imageGeneration = false;
  let speechRecognition = null;
  let toastTimer = null;

  function uid() { return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`; }
  function loadConversations() {
    try { const value = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]'); return Array.isArray(value) ? value : []; }
    catch { return []; }
  }
  function saveConversations() {
    try {
      const compact = conversations.slice(0, 40).map(c => ({
        ...c,
        messages: (c.messages || []).map(m => ({ ...m, images: (m.images || []).filter(src => src.length < 250000) }))
      }));
      localStorage.setItem(STORAGE_KEY, JSON.stringify(compact));
    } catch { showToast('Browser storage is full. Remove a few older chats.'); }
  }
  function activeConversation() { return conversations.find(c => c.id === currentId) || null; }
  function showToast(message) {
    els.toast.textContent = message;
    els.toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => els.toast.classList.remove('show'), 2600);
  }
  async function api(url, options = {}) {
    if (url === '/api/config') return { requiresPassword: false, apiReady: true };
    if (url === '/api/chat') {
      const payload = JSON.parse(options.body || '{}');
      const question = (payload.message || '').trim();
      return {
        text: question
          ? `Thanks for trying NOVA! This is the public website preview. The AI backend is not connected yet, so I can't answer "${question}" with a real AI response.`
          : 'NOVA preview is online. Connect an AI backend later to enable real answers.',
        images: [], sources: [], model: 'Preview'
      };
    }
    if (url === '/api/session') return {};
    if (url === '/api/logout' || url === '/api/login') return {};
    throw new Error('This feature is not available in the website preview yet.');
  }

  async function init() {
    try { config = await api('/api/config'); }
    catch { config = { requiresPassword: false, apiReady: false }; }
    if (config.requiresPassword) {
      const authenticated = await sessionCheck().catch(() => false);
      if (authenticated) showApp(); else showLogin();
      els.logoutBtn.classList.remove('hidden');
    } else {
      showApp();
      els.logoutBtn.classList.add('hidden');
    }
    applyTheme(localStorage.getItem(THEME_KEY) || 'dark');
    updateConnection();
    renderConversationList();
    wireEvents();
    if (conversations.length) openConversation(conversations[0].id);
    else startNewChat(false);
    showToast('NOVA preview is live. Real AI will be connected later.');
  }

  // The session route is intentionally tiny: it reveals only whether this browser is authenticated.
  async function sessionCheck() {
    const response = await fetch('/api/session', { credentials: 'same-origin' });
    return response.ok;
  }
  function showLogin() { els.loginScreen.classList.remove('hidden'); els.appShell.classList.add('hidden'); }
  function showApp() { els.loginScreen.classList.add('hidden'); els.appShell.classList.remove('hidden'); }
  function updateConnection() {
    els.connectionStatus.textContent = 'Preview mode · AI not connected';
    const dot = document.querySelector('.status-dot');
    if (dot) dot.classList.remove('online');
  }
  function applyTheme(theme) {
    document.body.classList.toggle('light-theme', theme === 'light');
    els.themeBtn.querySelector('.nav-tail').textContent = theme === 'light' ? 'Light' : 'Dark';
    localStorage.setItem(THEME_KEY, theme);
  }

  function startNewChat(focus = true) {
    currentId = uid();
    const item = { id: currentId, title: 'New chat', messages: [], responseId: null, starred: false, createdAt: Date.now(), updatedAt: Date.now() };
    conversations.unshift(item);
    saveConversations();
    renderConversationList();
    renderMessages();
    closeSidebar();
    if (focus) els.messageInput.focus();
  }
  function openConversation(id) {
    if (!conversations.some(c => c.id === id)) return;
    currentId = id;
    renderConversationList();
    renderMessages();
    closeSidebar();
  }
  function renderConversationList() {
    const filtered = els.savedChatsBtn.classList.contains('active') ? conversations.filter(c => c.starred) : conversations;
    els.conversationList.innerHTML = '';
    if (!filtered.length) {
      const empty = document.createElement('div'); empty.className = 'empty-history'; empty.textContent = 'No conversations yet.'; els.conversationList.append(empty); return;
    }
    filtered.slice(0, 40).forEach(c => {
      const row = document.createElement('div');
      row.className = `conversation-item${c.id === currentId ? ' selected' : ''}`;
      row.tabIndex = 0;
      row.setAttribute('role', 'button');
      const name = document.createElement('span'); name.className = 'conversation-name'; name.textContent = c.title || 'New chat';
      const star = document.createElement('button'); star.className = 'star-toggle'; star.type = 'button';
      star.textContent = c.starred ? '★' : '☆'; star.title = c.starred ? 'Remove from starred' : 'Add to starred';
      star.setAttribute('aria-label', star.title);
      star.addEventListener('click', event => { event.stopPropagation(); c.starred = !c.starred; saveConversations(); renderConversationList(); });
      row.append(name, star);
      row.addEventListener('click', () => openConversation(c.id));
      row.addEventListener('keydown', event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); openConversation(c.id); } });
      els.conversationList.append(row);
    });
  }
  function renderMessages() {
    const conversation = activeConversation();
    if (!conversation) { els.welcomeView.classList.remove('hidden'); els.messages.classList.add('hidden'); return; }
    els.topbarTitle.textContent = conversation.title === 'New chat' ? 'New chat' : conversation.title;
    const hasMessages = conversation.messages.length > 0;
    els.welcomeView.classList.toggle('hidden', hasMessages);
    els.messages.classList.toggle('hidden', !hasMessages);
    els.messages.innerHTML = '';
    conversation.messages.forEach((message, index) => appendMessage(message, index, false));
    scrollToBottom();
  }
  function appendMessage(message, index, scroll = true) {
    const wrapper = document.createElement('article');
    wrapper.className = `message ${message.role}`;
    const avatar = document.createElement('div'); avatar.className = 'message-avatar'; avatar.textContent = message.role === 'assistant' ? 'N' : 'Y';
    const body = document.createElement('div'); body.className = 'message-body';
    const meta = document.createElement('div'); meta.className = 'message-meta';
    const who = document.createElement('strong'); who.textContent = message.role === 'assistant' ? 'NOVA' : 'You';
    const time = document.createElement('span'); time.textContent = message.time || '';
    meta.append(who, time);
    const content = document.createElement('div'); content.className = 'message-content';
    if (message.role === 'assistant') {
      const raw = message.text || '';
      if (window.marked && window.DOMPurify) content.innerHTML = window.DOMPurify.sanitize(window.marked.parse(raw, { breaks: true, gfm: true }));
      else content.textContent = raw;
    } else {
      content.textContent = message.text || '(File attached)';
      if (message.files?.length) {
        const files = document.createElement('div'); files.className = 'message-attachments'; files.textContent = '↳ ' + message.files.join(' · '); content.prepend(files);
      }
    }
    body.append(meta, content);
    if (message.role === 'assistant') {
      (message.images || []).forEach((src, imageIndex) => {
        const img = document.createElement('img'); img.src = src; img.alt = 'Image generated by NOVA'; img.className = 'generated-image'; body.append(img);
        const download = document.createElement('a'); download.className = 'download-image'; download.href = src; download.download = `nova-image-${imageIndex + 1}.png`; download.textContent = 'Download image'; body.append(download);
      });
      if (message.sources?.length) {
        const sources = document.createElement('div'); sources.className = 'source-list';
        message.sources.forEach(source => {
          const a = document.createElement('a'); a.className = 'source-link'; a.href = source.url; a.target = '_blank'; a.rel = 'noreferrer'; a.textContent = source.title || new URL(source.url).hostname; sources.append(a);
        });
        body.append(sources);
      }
      const actions = document.createElement('div'); actions.className = 'message-actions';
      const copy = document.createElement('button'); copy.textContent = 'Copy'; copy.addEventListener('click', () => copyText(message.text || ''));
      const speak = document.createElement('button'); speak.textContent = 'Read aloud'; speak.addEventListener('click', () => speakText(message.text || ''));
      actions.append(copy, speak); body.append(actions);
    }
    wrapper.append(avatar, body); els.messages.append(wrapper);
    if (scroll) scrollToBottom();
  }
  function addTyping() {
    removeTyping();
    const wrapper = document.createElement('article'); wrapper.className = 'message assistant'; wrapper.id = 'typingMessage';
    wrapper.innerHTML = '<div class="message-avatar">N</div><div class="message-body"><div class="message-meta"><strong>NOVA</strong><span>Thinking…</span></div><div class="typing-dots"><i></i><i></i><i></i></div></div>';
    els.messages.append(wrapper); scrollToBottom();
  }
  function removeTyping() { $('#typingMessage')?.remove(); }
  function scrollToBottom() { requestAnimationFrame(() => { els.chatArea.scrollTop = els.chatArea.scrollHeight; }); }
  function setMode(button, on) { button.classList.toggle('active', on); button.setAttribute('aria-pressed', String(on)); }
  function closeSidebar() { els.sidebar.classList.remove('open'); els.sidebarScrim.classList.remove('show'); }
  function showSidebar() { els.sidebar.classList.add('open'); els.sidebarScrim.classList.add('show'); }
  function copyText(text) { navigator.clipboard?.writeText(text).then(() => showToast('Copied to clipboard.')).catch(() => showToast('Could not access clipboard.')); }
  function speakText(text) {
    if (!('speechSynthesis' in window)) return showToast('Read aloud is not supported in this browser.');
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text.slice(0, 12000));
    utterance.rate = 1; utterance.pitch = 1; window.speechSynthesis.speak(utterance);
  }
  function autoResize() { els.messageInput.style.height = 'auto'; els.messageInput.style.height = `${Math.min(els.messageInput.scrollHeight, 180)}px`; }
  function titleFrom(text) { const clean = (text || 'New chat').replace(/\s+/g, ' ').trim(); return clean.length > 34 ? `${clean.slice(0, 34)}…` : (clean || 'New chat'); }

  async function readFiles(files) {
    const newFiles = Array.from(files || []);
    if (pendingFiles.length + newFiles.length > 4) { showToast('You can attach up to 4 files per message.'); return; }
    for (const file of newFiles) {
      if (file.size > 7 * 1024 * 1024) { showToast(`${file.name} is larger than 7 MB.`); continue; }
      const ext = file.name.split('.').pop().toLowerCase();
      const allowed = 'pdf doc docx rtf odt ppt pptx xls xlsx csv tsv txt md json html xml js py java css sql png jpg jpeg webp gif'.split(' ');
      if (!allowed.includes(ext)) { showToast(`${file.name}: file type not supported.`); continue; }
      const dataUrl = await new Promise((resolve, reject) => {
        const reader = new FileReader(); reader.onload = () => resolve(reader.result); reader.onerror = () => reject(new Error(`Could not read ${file.name}`)); reader.readAsDataURL(file);
      }).catch(error => { showToast(error.message); return null; });
      if (dataUrl) pendingFiles.push({ name: file.name, dataUrl, size: file.size });
    }
    renderAttachmentPreview();
  }
  function renderAttachmentPreview() {
    els.attachmentPreview.innerHTML = '';
    els.attachmentPreview.classList.toggle('hidden', pendingFiles.length === 0);
    pendingFiles.forEach((file, index) => {
      const chip = document.createElement('div'); chip.className = 'attachment-chip';
      const icon = document.createElement('span'); icon.textContent = /\.(png|jpe?g|webp|gif)$/i.test(file.name) ? '▧' : '▤';
      const name = document.createElement('span'); name.textContent = file.name;
      const remove = document.createElement('button'); remove.type = 'button'; remove.textContent = '×'; remove.setAttribute('aria-label', `Remove ${file.name}`);
      remove.addEventListener('click', () => { pendingFiles.splice(index, 1); renderAttachmentPreview(); });
      chip.append(icon, name, remove); els.attachmentPreview.append(chip);
    });
  }

  async function sendMessage() {
    if (sending) return;
    const text = els.messageInput.value.trim();
    if (!text && !pendingFiles.length) return;
    
    let conversation = activeConversation();
    if (!conversation) { startNewChat(false); conversation = activeConversation(); }
    sending = true; els.sendBtn.disabled = true;
    const filesToSend = pendingFiles.slice();
    const userMessage = { role: 'user', text, files: filesToSend.map(f => f.name), time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) };
    conversation.messages.push(userMessage);
    if (conversation.title === 'New chat') conversation.title = titleFrom(text || filesToSend[0]?.name);
    conversation.updatedAt = Date.now();
    els.messageInput.value = ''; autoResize(); pendingFiles = []; renderAttachmentPreview();
    els.welcomeView.classList.add('hidden'); els.messages.classList.remove('hidden');
    appendMessage(userMessage, conversation.messages.length - 1);
    renderConversationList();
    addTyping();
    try {
      const payload = {
        message: text,
        attachments: filesToSend.map(({ name, dataUrl }) => ({ name, dataUrl })),
        previousResponseId: conversation.responseId,
        model: els.modelSelect.value,
        webSearch,
        deepResearch,
        imageGeneration
      };
      const result = await api('/api/chat', { method: 'POST', body: JSON.stringify(payload) });
      conversation.responseId = result.id || conversation.responseId;
      const assistantMessage = {
        role: 'assistant', text: result.text || '', images: result.images || [], sources: result.sources || [],
        time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }), model: result.model
      };
      conversation.messages.push(assistantMessage);
      appendMessage(assistantMessage, conversation.messages.length - 1);
      conversation.updatedAt = Date.now();
      saveConversations();
      renderConversationList();
    } catch (error) {
      const assistantMessage = { role: 'assistant', text: `I hit a snag: ${error.message}\n\nCheck the server setup and try again.`, time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) };
      conversation.messages.push(assistantMessage); appendMessage(assistantMessage, conversation.messages.length - 1); saveConversations();
    } finally {
      removeTyping(); sending = false; els.sendBtn.disabled = false; els.messageInput.focus();
    }
  }

  function wireEvents() {
    [els.webSearchBtn, els.deepResearchBtn, els.imageGenBtn, els.attachBtn].forEach(button => {
      button.addEventListener('click', event => {
        event.stopImmediatePropagation();
        showToast('This tool will be enabled when NOVA gets its AI backend.');
      }, true);
    });
    els.loginForm.addEventListener('submit', async event => {
      event.preventDefault(); els.loginError.textContent = '';
      try { await api('/api/login', { method: 'POST', body: JSON.stringify({ password: els.passwordInput.value }) }); showApp(); els.passwordInput.value = ''; }
      catch (error) { els.loginError.textContent = error.message; }
    });
    els.newChatBtn.addEventListener('click', () => startNewChat());
    els.newChatTopBtn.addEventListener('click', () => startNewChat());
    els.sendBtn.addEventListener('click', sendMessage);
    els.messageInput.addEventListener('input', autoResize);
    els.messageInput.addEventListener('keydown', event => { if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); sendMessage(); } });
    els.attachBtn.addEventListener('click', () => els.fileInput.click());
    els.fileInput.addEventListener('change', async event => { await readFiles(event.target.files); event.target.value = ''; });
    els.webSearchBtn.addEventListener('click', () => { webSearch = !webSearch; if (webSearch && deepResearch) deepResearch = false; setMode(els.webSearchBtn, webSearch); setMode(els.deepResearchBtn, deepResearch); });
    els.deepResearchBtn.addEventListener('click', () => { deepResearch = !deepResearch; if (deepResearch) { webSearch = false; imageGeneration = false; els.modelSelect.value = 'gpt-6.3-astra'; } setMode(els.deepResearchBtn, deepResearch); setMode(els.webSearchBtn, webSearch); setMode(els.imageGenBtn, imageGeneration); });
    els.imageGenBtn.addEventListener('click', () => { imageGeneration = !imageGeneration; if (imageGeneration) deepResearch = false; setMode(els.imageGenBtn, imageGeneration); setMode(els.deepResearchBtn, deepResearch); });
    els.openSidebar.addEventListener('click', showSidebar); els.closeSidebar.addEventListener('click', closeSidebar); els.sidebarScrim.addEventListener('click', closeSidebar);
    els.clearHistoryBtn.addEventListener('click', () => { if (!confirm('Clear all saved conversations from this browser?')) return; conversations = []; currentId = null; saveConversations(); startNewChat(false); });
    els.allChatsBtn.addEventListener('click', () => { els.allChatsBtn.classList.add('active'); els.savedChatsBtn.classList.remove('active'); renderConversationList(); });
    els.savedChatsBtn.addEventListener('click', () => { els.savedChatsBtn.classList.add('active'); els.allChatsBtn.classList.remove('active'); renderConversationList(); });
    els.themeBtn.addEventListener('click', () => applyTheme(document.body.classList.contains('light-theme') ? 'dark' : 'light'));
    els.helpBtn.addEventListener('click', () => els.helpDialog.showModal()); els.closeHelp.addEventListener('click', () => els.helpDialog.close());
    els.logoutBtn.addEventListener('click', async () => { await api('/api/logout', { method: 'POST', body: '{}' }).catch(() => {}); showLogin(); });
    document.querySelectorAll('.suggestion-card').forEach(card => card.addEventListener('click', () => { els.messageInput.value = card.dataset.prompt; autoResize(); els.messageInput.focus(); }));
    els.micBtn.addEventListener('click', toggleVoiceInput);
    document.addEventListener('keydown', event => { if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') { event.preventDefault(); startNewChat(); } if (event.key === 'Escape') closeSidebar(); });
  }

  function toggleVoiceInput() {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) { showToast('Voice input is not supported in this browser. Try Chrome.'); return; }
    if (speechRecognition) { speechRecognition.stop(); speechRecognition = null; els.micBtn.classList.remove('listening'); return; }
    speechRecognition = new SpeechRecognition();
    speechRecognition.lang = navigator.language || 'en-IN'; speechRecognition.interimResults = true; speechRecognition.continuous = false;
    speechRecognition.onstart = () => { els.micBtn.classList.add('listening'); showToast('Listening…'); };
    speechRecognition.onresult = event => { let transcript = ''; for (let i = event.resultIndex; i < event.results.length; i++) transcript += event.results[i][0].transcript; els.messageInput.value = transcript; autoResize(); };
    speechRecognition.onerror = () => showToast('Microphone input stopped. Check browser permission.');
    speechRecognition.onend = () => { els.micBtn.classList.remove('listening'); speechRecognition = null; };
    try { speechRecognition.start(); } catch { showToast('Could not start voice input.'); speechRecognition = null; }
  }

  init();
})();

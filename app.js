(() => {
  "use strict";

  const $ = (selector) => document.querySelector(selector);
  const WORKER_URL = "https://nova-ai-brain.zaiduu1911.workers.dev/api/chat";
  const STORAGE_KEY = "nova_conversations_v1";
  const THEME_KEY = "nova_theme_v1";

  const els = {
    sidebar: $("#sidebar"), sidebarScrim: $("#sidebarScrim"),
    openSidebar: $("#openSidebar"), closeSidebar: $("#closeSidebar"),
    newChatBtn: $("#newChatBtn"), newChatTopBtn: $("#newChatTopBtn"),
    conversationList: $("#conversationList"), clearHistoryBtn: $("#clearHistoryBtn"),
    allChatsBtn: $("#allChatsBtn"), savedChatsBtn: $("#savedChatsBtn"),
    themeBtn: $("#themeBtn"), helpBtn: $("#helpBtn"), helpDialog: $("#helpDialog"),
    closeHelp: $("#closeHelp"), connectionStatus: $("#connectionStatus"),
    statusDot: $("#statusDot"), welcomeView: $("#welcomeView"),
    messages: $("#messages"), chatArea: $("#chatArea"), topbarTitle: $("#topbarTitle"),
    messageInput: $("#messageInput"), sendBtn: $("#sendBtn"),
    attachBtn: $("#attachBtn"), fileInput: $("#fileInput"),
    attachmentPreview: $("#attachmentPreview"), webSearchBtn: $("#webSearchBtn"),
    deepResearchBtn: $("#deepResearchBtn"), imageGenBtn: $("#imageGenBtn"),
    micBtn: $("#micBtn"), toast: $("#toast")
  };

  let conversations = loadConversations();
  let currentId = null;
  let sending = false;
  let speechRecognition = null;
  let toastTimer = null;
  let pendingFiles = [];

  function uid() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }

  function loadConversations() {
    try {
      const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  function saveConversations() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(conversations.slice(0, 40)));
    } catch {
      showToast("Browser storage is full.");
    }
  }

  function activeConversation() {
    return conversations.find((conversation) => conversation.id === currentId);
  }

  function showToast(message) {
    els.toast.textContent = message;
    els.toast.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => els.toast.classList.remove("show"), 2600);
  }

  function applyTheme(theme) {
    document.body.classList.toggle("light-theme", theme === "light");
    const tail = els.themeBtn.querySelector(".nav-tail");
    if (tail) tail.textContent = theme === "light" ? "Light" : "Dark";
    localStorage.setItem(THEME_KEY, theme);
  }

  function closeSidebar() {
    els.sidebar.classList.remove("open");
    els.sidebarScrim.classList.remove("show");
  }

  function openSidebar() {
    els.sidebar.classList.add("open");
    els.sidebarScrim.classList.add("show");
  }

  function startNewChat(focus = true) {
    const conversation = {
      id: uid(), title: "New chat", messages: [], starred: false, createdAt: Date.now()
    };
    conversations.unshift(conversation);
    currentId = conversation.id;
    document.body.classList.remove("nova-composing");
    saveConversations();
    renderConversationList();
    renderMessages();
    closeSidebar();
    if (focus) els.messageInput.focus();
  }

  function openConversation(id) {
    if (!conversations.some((conversation) => conversation.id === id)) return;
    currentId = id;
    renderConversationList();
    renderMessages();
    closeSidebar();
  }

  function renderConversationList() {
    const showingStarred = els.savedChatsBtn.classList.contains("active");
    const list = showingStarred ? conversations.filter((item) => item.starred) : conversations;
    els.conversationList.replaceChildren();

    if (!list.length) {
      const empty = document.createElement("div");
      empty.className = "empty-history";
      empty.textContent = "No conversations yet.";
      els.conversationList.append(empty);
      return;
    }

    list.slice(0, 40).forEach((conversation) => {
      const row = document.createElement("div");
      row.className = "conversation-item" + (conversation.id === currentId ? " selected" : "");
      const name = document.createElement("span");
      name.className = "conversation-name";
      name.textContent = conversation.title;
      const star = document.createElement("button");
      star.className = "star-toggle";
      star.type = "button";
      star.textContent = conversation.starred ? "★" : "☆";
      star.setAttribute("aria-label", conversation.starred ? "Unstar chat" : "Star chat");
      star.addEventListener("click", (event) => {
        event.stopPropagation();
        conversation.starred = !conversation.starred;
        saveConversations();
        renderConversationList();
      });
      row.append(name, star);
      row.addEventListener("click", () => openConversation(conversation.id));
      els.conversationList.append(row);
    });
  }

  function titleFrom(text) {
    const clean = (text || "New chat").replace(/\s+/g, " ").trim();
    return clean.length > 34 ? clean.slice(0, 34) + "…" : clean;
  }

  function renderMessage(message, streaming = false) {
    const wrapper = document.createElement("article");
    wrapper.className = "message " + message.role;
    const avatar = document.createElement("div");
    avatar.className = "message-avatar";
    avatar.textContent = message.role === "assistant" ? "N" : "Y";

    const body = document.createElement("div");
    body.className = "message-body";
    const meta = document.createElement("div");
    meta.className = "message-meta";
    const who = document.createElement("strong");
    who.textContent = message.role === "assistant" ? "NOVA" : "You";
    const time = document.createElement("span");
    time.textContent = message.time || "";
    meta.append(who, time);

    const content = document.createElement("div");
    content.className = "message-content" + (streaming ? " streaming" : "");
    if (message.role === "assistant" && window.marked && window.DOMPurify) {
      content.innerHTML = window.DOMPurify.sanitize(
        window.marked.parse(message.text || "", { breaks: true, gfm: true })
      );
    } else {
      content.textContent = message.text || "";
    }
    body.append(meta, content);

    if (message.role === "assistant" && !streaming) {
      const actions = document.createElement("div");
      actions.className = "message-actions";
      const copy = document.createElement("button");
      copy.type = "button";
      copy.textContent = "Copy";
      copy.addEventListener("click", async () => {
        try {
          await navigator.clipboard.writeText(message.text || "");
          showToast("Copied!");
        } catch {
          showToast("Copy is unavailable in this browser.");
        }
      });
      const speak = document.createElement("button");
      speak.type = "button";
      speak.textContent = "Read aloud";
      speak.addEventListener("click", () => speakText(message.text || ""));
      actions.append(copy, speak);
      body.append(actions);
    }

    wrapper.append(avatar, body);
    els.messages.append(wrapper);
    scrollToBottom();
    return { wrapper, content };
  }

  function renderMessages() {
    const conversation = activeConversation();
    if (!conversation) return;
    els.topbarTitle.textContent = conversation.title;
    const hasMessages = conversation.messages.length > 0;
    els.welcomeView.classList.toggle("hidden", hasMessages);
    els.messages.classList.toggle("hidden", !hasMessages);
    els.messages.replaceChildren();
    conversation.messages.forEach((message) => renderMessage(message));
    scrollToBottom();
  }

  function scrollToBottom() {
    requestAnimationFrame(() => {
      els.chatArea.scrollTop = els.chatArea.scrollHeight;
    });
  }

  function autoResize() {
    els.messageInput.style.height = "auto";
    els.messageInput.style.height = Math.min(els.messageInput.scrollHeight, 180) + "px";
  }

  function addThinking() {
    const node = document.createElement("article");
    node.className = "message assistant";
    node.id = "typingMessage";
    node.innerHTML = '<div class="message-avatar">N</div><div class="message-body"><div class="message-meta"><strong>NOVA</strong><span>Thinking…</span></div><div class="typing-dots"><i></i><i></i><i></i></div></div>';
    els.messages.append(node);
    scrollToBottom();
  }

  function removeThinking() {
    $("#typingMessage")?.remove();
  }

  async function streamReply(message, history, onText) {
    const response = await fetch(WORKER_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message, history })
    });

    if (!response.ok) {
      let detail = "AI request failed (" + response.status + ").";
      try {
        const data = await response.json();
        detail = data.error || detail;
      } catch {}
      throw new Error(detail);
    }

    if (!response.body) throw new Error("Streaming is not supported by this browser.");
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    let fullText = "";

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const events = buffer.split(/\r?\n\r?\n/);
      buffer = events.pop() || "";

      for (const eventBlock of events) {
        const dataLines = eventBlock.split(/\r?\n/)
          .filter((line) => line.startsWith("data:"))
          .map((line) => line.slice(5).trim());
        for (const dataLine of dataLines) {
          if (!dataLine || dataLine === "[DONE]") continue;
          let payload;
          try { payload = JSON.parse(dataLine); } catch { continue; }
          const piece =
            payload?.choices?.[0]?.delta?.content ??
            payload?.response ??
            payload?.result?.response ??
            "";
          if (typeof piece === "string" && piece) {
            fullText += piece;
            onText(fullText);
          }
          if (payload?.error) throw new Error(payload.error);
        }
      }
    }

    if (buffer.trim()) {
      const match = buffer.match(/^data:\s*(.+)$/m);
      if (match && match[1] !== "[DONE]") {
        try {
          const payload = JSON.parse(match[1]);
          const piece = payload?.choices?.[0]?.delta?.content ?? payload?.response ?? "";
          if (typeof piece === "string" && piece) {
            fullText += piece;
            onText(fullText);
          }
        } catch {}
      }
    }

    if (!fullText.trim()) throw new Error("The model returned an empty response.");
    return fullText;
  }

  async function sendMessage() {
    if (sending) return;
    const text = els.messageInput.value.trim();
    document.body.classList.remove("nova-composing");
    if (!text) {
      if (pendingFiles.length) showToast("File analysis is not connected yet. Send a text message instead.");
      return;
    }

    if (!activeConversation()) startNewChat(false);
    const conversation = activeConversation();
    sending = true;
    els.sendBtn.disabled = true;
    els.micBtn.disabled = true;

    const userMessage = {
      role: "user", text,
      time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
    };
    conversation.messages.push(userMessage);
    if (conversation.title === "New chat") conversation.title = titleFrom(text);
    els.messageInput.value = "";
    autoResize();
    pendingFiles = [];
    renderAttachmentPreview();
    els.welcomeView.classList.add("hidden");
    els.messages.classList.remove("hidden");
    renderMessage(userMessage);
    renderConversationList();
    addThinking();

    const history = conversation.messages.slice(-12, -1).map((item) => ({
      role: item.role,
      content: item.text
    }));

    try {
      removeThinking();
      const assistantMessage = {
        role: "assistant", text: "",
        time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
      };
      conversation.messages.push(assistantMessage);
      const rendered = renderMessage(assistantMessage, true);

      const answer = await streamReply(text, history, (partial) => {
        assistantMessage.text = partial;
        if (window.marked && window.DOMPurify) {
          rendered.content.innerHTML = window.DOMPurify.sanitize(
            window.marked.parse(partial, { breaks: true, gfm: true })
          );
        } else {
          rendered.content.textContent = partial;
        }
        scrollToBottom();
      });

      assistantMessage.text = answer;
      rendered.wrapper.remove();
      renderMessage(assistantMessage);
      saveConversations();
      renderConversationList();
    } catch (error) {
      removeThinking();
      const last = conversation.messages[conversation.messages.length - 1];
      if (last && last.role === "assistant" && !last.text) conversation.messages.pop();
      const errorMessage = {
        role: "assistant",
        text: "I couldn't complete that request: " + error.message,
        time: ""
      };
      conversation.messages.push(errorMessage);
      renderMessage(errorMessage);
      saveConversations();
    } finally {
      removeThinking();
      sending = false;
      els.sendBtn.disabled = false;
      els.micBtn.disabled = false;
      els.messageInput.focus();
    }
  }

  function renderAttachmentPreview() {
    els.attachmentPreview.replaceChildren();
    pendingFiles.forEach((file, index) => {
      const chip = document.createElement("div");
      chip.className = "attachment-chip";
      chip.append(document.createTextNode(file.name));
      const remove = document.createElement("button");
      remove.type = "button";
      remove.textContent = "×";
      remove.setAttribute("aria-label", "Remove " + file.name);
      remove.addEventListener("click", () => {
        pendingFiles.splice(index, 1);
        renderAttachmentPreview();
      });
      chip.append(remove);
      els.attachmentPreview.append(chip);
    });
    els.attachmentPreview.classList.toggle("hidden", pendingFiles.length === 0);
  }

  function speakText(text) {
    if (!("speechSynthesis" in window)) {
      showToast("Read aloud is not supported.");
      return;
    }
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(new SpeechSynthesisUtterance(text.slice(0, 12000)));
  }

  function toggleVoiceInput() {
    const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!Recognition) {
      showToast("Voice input is not supported in this browser.");
      return;
    }
    if (speechRecognition) {
      speechRecognition.stop();
      return;
    }
    speechRecognition = new Recognition();
    speechRecognition.lang = navigator.language || "en-IN";
    speechRecognition.interimResults = true;
    speechRecognition.continuous = false;
    els.micBtn.classList.add("listening");
    speechRecognition.onresult = (event) => {
      let transcript = "";
      for (let i = 0; i < event.results.length; i++) {
        transcript += event.results[i][0].transcript;
      }
      els.messageInput.value = transcript;
      autoResize();
    };
    speechRecognition.onerror = () => showToast("Microphone input stopped.");
    speechRecognition.onend = () => {
      speechRecognition = null;
      els.micBtn.classList.remove("listening");
    };
    try { speechRecognition.start(); }
    catch {
      speechRecognition = null;
      els.micBtn.classList.remove("listening");
      showToast("Could not start the microphone.");
    }
  }

  async function checkConnection() {
    try {
      const response = await fetch(WORKER_URL.replace(/\/api\/chat$/, "/"), { method: "GET" });
      const data = await response.json();
      if (!response.ok || data.status !== "online" || !data.aiBinding) throw new Error();
      els.connectionStatus.textContent = "Cloud AI · Connected";
      els.statusDot.classList.add("online");
    } catch {
      els.connectionStatus.textContent = "AI connection needs checking";
      els.statusDot.classList.remove("online");
    }
  }

  function wireEvents() {
    els.newChatBtn.addEventListener("click", () => startNewChat());
    els.newChatTopBtn.addEventListener("click", () => startNewChat());
    els.sendBtn.addEventListener("click", sendMessage);
    els.messageInput.addEventListener("input", () => {
      autoResize();
      document.body.classList.toggle(
        "nova-composing",
        els.messageInput.value.trim().length > 0 && !activeConversation()?.messages.length
      );
    });
    els.messageInput.addEventListener("keydown", (event) => {
      if (event.key === "Enter" && !event.shiftKey) {
        event.preventDefault();
        sendMessage();
      }
    });
    els.openSidebar.addEventListener("click", openSidebar);
    els.closeSidebar.addEventListener("click", closeSidebar);
    els.sidebarScrim.addEventListener("click", closeSidebar);

    els.clearHistoryBtn.addEventListener("click", () => {
      if (!confirm("Clear all saved conversations?")) return;
      conversations = [];
      currentId = null;
      saveConversations();
      startNewChat(false);
    });
    els.allChatsBtn.addEventListener("click", () => {
      els.allChatsBtn.classList.add("active");
      els.savedChatsBtn.classList.remove("active");
      renderConversationList();
    });
    els.savedChatsBtn.addEventListener("click", () => {
      els.savedChatsBtn.classList.add("active");
      els.allChatsBtn.classList.remove("active");
      renderConversationList();
    });
    els.themeBtn.addEventListener("click", () => {
      applyTheme(document.body.classList.contains("light-theme") ? "dark" : "light");
    });
    els.helpBtn.addEventListener("click", () => els.helpDialog.showModal());
    els.closeHelp.addEventListener("click", () => els.helpDialog.close());
    els.attachBtn.addEventListener("click", () => els.fileInput.click());
    els.fileInput.addEventListener("change", (event) => {
      pendingFiles = Array.from(event.target.files || []).slice(0, 4);
      renderAttachmentPreview();
      if (pendingFiles.length) showToast("Files can be previewed, but file analysis is not connected yet.");
      event.target.value = "";
    });
    els.micBtn.addEventListener("click", toggleVoiceInput);

    document.querySelectorAll(".suggestion-card").forEach((card) => {
      card.addEventListener("click", () => {
        els.messageInput.value = card.dataset.prompt || "";
        autoResize();
        els.messageInput.focus();
      });
    });

    [els.webSearchBtn, els.deepResearchBtn, els.imageGenBtn].forEach((button) => {
      button.addEventListener("click", () => showToast("This feature is not connected yet."));
    });

    document.addEventListener("keydown", (event) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        startNewChat();
      }
      if (event.key === "Escape") closeSidebar();
    });
  }

  function init() {
    applyTheme(localStorage.getItem(THEME_KEY) || "dark");
    wireEvents();
    if (conversations.length) {
      currentId = conversations[0].id;
      renderConversationList();
      renderMessages();
    } else {
      startNewChat(false);
    }
    checkConnection();
  }

  init();
})();
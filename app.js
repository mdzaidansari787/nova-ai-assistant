
(() => {
  "use strict";

  const $ = (s) => document.querySelector(s);
  const $$ = (s) => document.querySelectorAll(s);

  const WORKER_URL =
    "https://nova-ai-brain.zaiduu1911.workers.dev/api/chat";

  const STORAGE_KEY = "omnix_conversations_v1";
  const THEME_KEY = "omnix_theme_v1";

  const app = $("#app");
  const form = $("#chatForm");
  const prompt = $("#prompt");
  const sendBtn = $("#sendBtn");
  const micBtn = $("#micBtn");
  const messages = $("#messages");
  const chatScroll = $("#chatScroll");
  const welcome = $("#welcome");
  const sidebar = $("#sidebar");
  const overlay = $("#overlay");
  const historyList = $("#historyList");
  const statusText = $("#statusText");

  let chats = [];
  let activeId = null;
  let busy = false;
  let recognition = null;
  let listening = false;
  let toastTimer;

  function uid() {
    return globalThis.crypto?.randomUUID?.() ||
      Date.now().toString(36) + Math.random().toString(36).slice(2);
  }

  function loadChats() {
    try {
      const data = JSON.parse(
        localStorage.getItem(STORAGE_KEY) || "[]"
      );
      chats = Array.isArray(data) ? data : [];
    } catch {
      chats = [];
    }
  }

  function saveChats() {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify(chats.slice(0, 50))
      );
    } catch {
      toast("Device storage is full.");
    }
  }

  function currentChat() {
    return chats.find(c => c.id === activeId);
  }

  function toast(message) {
    const el = $("#toast");
    el.textContent = message;
    el.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(
      () => el.classList.remove("show"), 2600
    );
  }

  function setStatus(text, thinking = false) {
    statusText.textContent = text;
    app.classList.toggle("thinking", thinking);
  }

  function setBusy(value) {
    busy = value;
    sendBtn.disabled = value;
    micBtn.disabled = value;
    $("#newChat").disabled = value;
    setStatus(value ? "Thinking" : "Ready", value);
  }

  function scrollBottom() {
    chatScroll.scrollTop = chatScroll.scrollHeight;
  }

  function resizeInput() {
    prompt.style.height = "auto";
    prompt.style.height =
      Math.min(prompt.scrollHeight, 120) + "px";
  }

  function updateMode() {
    const chat = currentChat();
    const home = !chat || chat.messages.length === 0;
    app.classList.toggle("home", home);
    welcome.hidden = !home;
  }

  function createLogo() {
    const el = document.createElement("div");
    el.className = "mini-logo";
    el.innerHTML =
      '<svg viewBox="0 0 100 100" aria-hidden="true">' +
      '<use href="#omnix-mark"/></svg>';
    return el;
  }

  function renderAnswer(el, content) {
    el.replaceChildren();

    const parts = String(content).split("```");

    parts.forEach((part, index) => {
      if (index % 2 === 1) {
        const pre = document.createElement("pre");
        const code = document.createElement("code");
        code.textContent = part.replace(
          /^[a-zA-Z0-9_+-]*\n/, ""
        );
        pre.appendChild(code);
        el.appendChild(pre);
      } else {
        el.appendChild(document.createTextNode(part));
      }
    });
  }

  function addMessage(role, content) {
    const row = document.createElement("div");
    row.className = "message " + role;

    if (role === "user") {
      const bubble = document.createElement("div");
      bubble.className = "user-bubble";
      bubble.textContent = content;
      row.appendChild(bubble);
      messages.appendChild(row);
      scrollBottom();
      return bubble;
    }

    row.appendChild(createLogo());

    const wrap = document.createElement("div");
    wrap.className = "assistant-content";

    const name = document.createElement("div");
    name.className = "assistant-name";
    name.textContent = "OMNIX";

    const answer = document.createElement("div");
    answer.className = "answer";
    renderAnswer(answer, content);

    wrap.append(name, answer);
    row.appendChild(wrap);
    messages.appendChild(row);
    scrollBottom();

    return answer;
  }

  function renderChat() {
    messages.replaceChildren();

    const chat = currentChat();
    if (chat) {
      chat.messages.forEach(m => {
        addMessage(m.role, m.content);
      });
    }

    updateMode();
    scrollBottom();
  }

  function openMenu() {
    renderHistory();
    sidebar.classList.add("open");
    overlay.hidden = false;
    prompt.blur();
  }

  function closeMenu() {
    sidebar.classList.remove("open");
    overlay.hidden = true;
  }

  function newChat() {
    if (busy) return;

    activeId = null;
    prompt.value = "";
    resizeInput();
    renderChat();
    closeMenu();
    setStatus("Ready");
  }

  function renderHistory() {
    historyList.replaceChildren();

    if (!chats.length) {
      const empty = document.createElement("p");
      empty.textContent = "No previous chats.";
      empty.style.color = "var(--muted)";
      empty.style.fontSize = "14px";
      historyList.appendChild(empty);
      return;
    }

    chats.forEach(chat => {
      const row = document.createElement("div");
      row.className = "history-row";

      const open = document.createElement("button");
      open.className = "history-open";
      if (chat.id === activeId) {
        open.classList.add("active");
      }
      open.textContent = chat.title || "New chat";

      open.onclick = () => {
        if (busy) return;
        activeId = chat.id;
        prompt.value = "";
        resizeInput();
        renderChat();
        closeMenu();
      };

      const del = document.createElement("button");
      del.className = "history-delete";
      del.textContent = "×";
      del.setAttribute("aria-label", "Delete chat");

      del.onclick = () => {
        if (busy) return;
        if (!confirm("Delete this conversation?")) return;

        chats = chats.filter(c => c.id !== chat.id);
        if (activeId === chat.id) {
          activeId = null;
          renderChat();
        }

        saveChats();
        renderHistory();
      };

      row.append(open, del);
      historyList.appendChild(row);
    });
  }

  async function readResponse(response, onText) {
    const type = response.headers.get("content-type") || "";

    if (type.includes("application/json")) {
      const data = await response.json();
      const result =
        data.response ??
        data.reply ??
        data.message ??
        data.choices?.[0]?.message?.content;

      if (typeof result !== "string") {
        throw new Error("Unexpected AI response.");
      }

      onText(result);
      return result;
    }

    if (!response.body) {
      const result = await response.text();
      onText(result);
      return result;
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();

    let buffer = "";
    let result = "";
    const sse = type.includes("text/event-stream");

    function consumeLine(line) {
      line = line.trim();

      if (!line.startsWith("data:")) return;

      const raw = line.slice(5).trim();
      if (!raw || raw === "[DONE]") return;

      try {
        const data = JSON.parse(raw);

        if (data.error) {
          throw new Error(
            typeof data.error === "string"
              ? data.error : "AI service error."
          );
        }

        const token =
          data.response ??
          data.choices?.[0]?.delta?.content ??
          data.delta?.text ??
          data.text ??
          "";

        if (typeof token === "string") {
          result += token;
          onText(result);
        }
      } catch (error) {
        if (!(error instanceof SyntaxError)) throw error;
      }
    }

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;

      const chunk = decoder.decode(value, { stream: true });

      if (sse) {
        buffer += chunk;
        const lines = buffer.split("\n");
        buffer = lines.pop() || "";
        lines.forEach(consumeLine);
      } else {
        result += chunk;
        onText(result);
      }
    }

    const tail = decoder.decode();

    if (sse) {
      buffer += tail;
      if (buffer.trim()) consumeLine(buffer);
    } else if (tail) {
      result += tail;
      onText(result);
    }

    return result;
  }

  async function sendMessage(value) {
    const text = String(value || "").trim();
    if (!text || busy) return;

    if (listening && recognition) {
      recognition.stop();
    }

    let chat = currentChat();

    if (!chat) {
      chat = {
        id: uid(),
        title: text.slice(0, 42),
        messages: [],
        updated: Date.now()
      };

      activeId = chat.id;
      chats.unshift(chat);
    }

    const previous = chat.messages
      .filter(m => m.role === "user" || m.role === "assistant")
      .slice(-10)
      .map(m => ({ role: m.role, content: m.content }));

    chat.messages.push({ role: "user", content: text });
    chat.updated = Date.now();

    prompt.value = "";
    resizeInput();
    prompt.blur();

    updateMode();
    addMessage("user", text);
    const answer = addMessage("assistant", "Thinking...");

    setBusy(true);
    saveChats();

    try {
      const response = await fetch(WORKER_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          message: text,
          history: previous
        })
      });

      if (!response.ok) {
        throw new Error("Server error: " + response.status);
      }

      setStatus("Responding", true);

      const result = await readResponse(response, partial => {
        renderAnswer(answer, partial);
        scrollBottom();
      });

      if (!result.trim()) {
        throw new Error("Empty response.");
      }

      chat.messages.push({
        role: "assistant",
        content: result
      });

      renderAnswer(answer, result);
      saveChats();

    } catch (error) {
      answer.textContent =
        "Connection failed. Check your internet or AI server and try again.";
      toast("Could not connect to OMNIX.");
    } finally {
      setBusy(false);
      scrollBottom();
    }
  }

  form.addEventListener("submit", event => {
    event.preventDefault();
    sendMessage(prompt.value);
  });

  prompt.addEventListener("input", resizeInput);

  prompt.addEventListener("keydown", event => {
    if (event.key === "Enter" &&
        !event.shiftKey &&
        !event.isComposing) {
      event.preventDefault();
      sendMessage(prompt.value);
    }
  });

  $$(".suggestions button").forEach(button => {
    button.addEventListener("click", () => {
      sendMessage(button.dataset.prompt);
    });
  });

  $("#menuBtn").onclick = openMenu;
  $("#closeMenu").onclick = closeMenu;
  overlay.onclick = closeMenu;
  $("#newChat").onclick = newChat;

  document.addEventListener("keydown", event => {
    if (event.key === "Escape") closeMenu();
  });

  function applyTheme(theme) {
    document.body.classList.toggle("dark", theme === "dark");

    const meta = document.querySelector(
      'meta[name="theme-color"]'
    );

    if (meta) {
      meta.content = theme === "dark" ? "#171c17" : "#E9E8E3";
    }
  }

  let theme = "light";
  try {
    theme = localStorage.getItem(THEME_KEY) || "light";
  } catch {}

  applyTheme(theme);

  $("#themeBtn").onclick = () => {
    theme = theme === "light" ? "dark" : "light";
    applyTheme(theme);
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch {}
  };

  function setupVoice() {
    const SpeechRecognition =
      window.SpeechRecognition ||
      window.webkitSpeechRecognition;

    if (!SpeechRecognition) {
      micBtn.onclick = () => {
        toast("Voice input is not supported in this browser.");
      };
      return;
    }

    recognition = new SpeechRecognition();
    recognition.lang = "en-IN";
    recognition.interimResults = false;
    recognition.continuous = false;

    micBtn.onclick = () => {
      if (busy) return;

      if (listening) {
        recognition.stop();
      } else {
        try {
          recognition.start();
        } catch {
          toast("Microphone is unavailable.");
        }
      }
    };

    recognition.onstart = () => {
      listening = true;
      micBtn.classList.add("listening");
      setStatus("Listening", true);
    };

    recognition.onresult = event => {
      const spoken =
        event.results[0][0].transcript;

      prompt.value =
        (prompt.value.trim() + " " + spoken).trim();

      resizeInput();
      prompt.focus();
    };

    recognition.onerror = event => {
      if (event.error !== "aborted") {
        toast("Voice input failed: " + event.error);
      }
    };

    recognition.onend = () => {
      listening = false;
      micBtn.classList.remove("listening");
      if (!busy) setStatus("Ready");
    };
  }

  function syncViewport() {
    const viewport = window.visualViewport;

    const height = viewport
      ? viewport.height
      : window.innerHeight;

    const top = viewport
      ? viewport.offsetTop
      : 0;

    app.style.setProperty("--app-height", height + "px");
    app.style.setProperty("--viewport-top", top + "px");

    const keyboardOpen =
      window.innerHeight - height > 120 ||
      (document.activeElement === prompt &&
       height < 500);

    app.classList.toggle("keyboard", keyboardOpen);

    if (document.activeElement === prompt) {
      scrollBottom();
    }
  }

  if (window.visualViewport) {
    window.visualViewport.addEventListener(
      "resize", syncViewport
    );
    window.visualViewport.addEventListener(
      "scroll", syncViewport
    );
  }

  window.addEventListener("resize", syncViewport);
  prompt.addEventListener("focus", syncViewport);
  prompt.addEventListener("blur", syncViewport);

  loadChats();
  setupVoice();
  syncViewport();
  renderChat();
  setBusy(false);
})();

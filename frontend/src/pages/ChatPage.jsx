import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import i18n from "../i18n/index.js";
import {
  getMessages,
  markChatRead,
  MESSAGE_MAX_LENGTH,
  sendMessage,
  sendTyping
} from "../api/chats.js";
import { useSocketEvent } from "../realtime/socket.js";
import { notifyChatsRead } from "../hooks/useUnreadChats.js";
import BackButton from "../components/BackButton.jsx";
import ErrorBox from "../components/ErrorBox.jsx";
import LoadingScreen from "../components/LoadingScreen.jsx";
import { formatDayLabel, formatTime, getInitials } from "../utils/format.js";

const TYPING_IDLE_MS = 2500;

// Tek bir sohbet: sürücü ↔ yolcu (bir koltuk isteği). Mesajlar anında gelir (chat:message),
// karşı taraf yazıyorsa "yazıyor..." (chat:typing), okuduysa ✓✓ (chat:read) görünür.
export default function ChatPage() {
  const { bookingId } = useParams();
  const { t } = useTranslation();
  const [conversation, setConversation] = useState(null);
  const [messages, setMessages] = useState([]);
  const [hasMore, setHasMore] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [error, setError] = useState("");
  const [sendError, setSendError] = useState("");
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [otherTyping, setOtherTyping] = useState(false);
  const listRef = useRef(null);
  const stickToBottom = useRef(true);
  const typingTimer = useRef(null);
  const typingSent = useRef(false);
  const otherTypingTimer = useRef(null);

  function read() {
    markChatRead(bookingId);
    notifyChatsRead();
  }

  useEffect(() => {
    setConversation(null);
    setError("");
    getMessages(bookingId)
      .then((result) => {
        setConversation(result.conversation);
        setMessages(result.messages);
        setHasMore(result.hasMore);
        stickToBottom.current = true;
        read();
      })
      .catch((err) => setError(err.message));
    return () => {
      if (typingSent.current) sendTyping(bookingId, false);
    };
  }, [bookingId]);

  // Yeni mesaj gelince en alta kaydır (kullanıcı yukarıda eski mesajları okumuyorsa).
  useLayoutEffect(() => {
    const el = listRef.current;
    if (el && stickToBottom.current) el.scrollTop = el.scrollHeight;
  }, [messages, otherTyping]);

  function addMessage(message) {
    setMessages((cur) => (cur.some((m) => m.id === message.id) ? cur : [...cur, message]));
  }

  useSocketEvent("chat:message", (event) => {
    if (event.bookingId !== bookingId) return;
    addMessage({
      id: event.message.id,
      senderId: event.message.sender_id,
      body: event.message.body,
      createdAt: event.message.created_at,
      readAt: event.message.read_at ?? null,
      mine: Boolean(event.message.mine)
    });
    if (!event.message.mine) {
      setOtherTyping(false);
      read();
    }
  });

  useSocketEvent("chat:typing", (event) => {
    if (event.bookingId !== bookingId) return;
    setOtherTyping(event.isTyping);
    clearTimeout(otherTypingTimer.current);
    // "Bıraktı" bilgisi kaybolursa birkaç saniye sonra kendiliğinden kalksın.
    if (event.isTyping) otherTypingTimer.current = setTimeout(() => setOtherTyping(false), 6000);
  });

  useSocketEvent("chat:read", (event) => {
    if (event.bookingId !== bookingId) return;
    const now = new Date().toISOString();
    setMessages((cur) => cur.map((m) => (m.mine && !m.readAt ? { ...m, readAt: now } : m)));
  });

  async function loadOlder() {
    if (!messages.length) return;
    setLoadingOlder(true);
    stickToBottom.current = false;
    const el = listRef.current;
    const prevHeight = el ? el.scrollHeight : 0;
    try {
      const result = await getMessages(bookingId, messages[0].createdAt);
      setMessages((cur) => [...result.messages, ...cur]);
      setHasMore(result.hasMore);
      // Kaydırma konumunu koru: eklenen eski mesajlar kadar aşağı it.
      requestAnimationFrame(() => {
        if (el) el.scrollTop = el.scrollHeight - prevHeight;
      });
    } catch (err) {
      setSendError(err.message);
    } finally {
      setLoadingOlder(false);
    }
  }

  function handleScroll() {
    const el = listRef.current;
    if (!el) return;
    stickToBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 60;
  }

  function handleDraftChange(event) {
    setDraft(event.target.value);
    if (!typingSent.current) {
      typingSent.current = true;
      sendTyping(bookingId, true);
    }
    clearTimeout(typingTimer.current);
    typingTimer.current = setTimeout(() => {
      typingSent.current = false;
      sendTyping(bookingId, false);
    }, TYPING_IDLE_MS);
  }

  async function handleSend(event) {
    event.preventDefault();
    const body = draft.trim();
    if (!body || sending) return;
    setSending(true);
    setSendError("");
    clearTimeout(typingTimer.current);
    if (typingSent.current) {
      typingSent.current = false;
      sendTyping(bookingId, false);
    }
    try {
      const message = await sendMessage(bookingId, body);
      stickToBottom.current = true;
      addMessage(message);
      setDraft("");
    } catch (err) {
      setSendError(err.message);
      if (err.code === "CHAT_CLOSED") {
        setConversation((cur) => cur && { ...cur, canWrite: false });
      }
    } finally {
      setSending(false);
    }
  }

  function handleKeyDown(event) {
    // Enter gönderir, Shift+Enter yeni satır.
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      handleSend(event);
    }
  }

  if (error) {
    return (
      <div className="page">
        <header className="top-bar">
          <BackButton />
          <h1 className="top-bar-title">{t("chat.title")}</h1>
        </header>
        <div className="center-screen">
          <ErrorBox message={error} />
          <Link to="/chats">{t("chat.backToList")}</Link>
        </div>
      </div>
    );
  }

  if (!conversation) return <LoadingScreen />;

  const other = conversation.otherUser;
  // Kapanma sebebi backend'den Türkçe geliyor; başka dillerde genel bir açıklama gösteriyoruz.
  const closedText =
    i18n.language === "tr" && conversation.closedReason
      ? conversation.closedReason
      : conversation.myRole === "admin"
        ? t("chat.adminReadOnly")
        : t("chat.closed");

  // Mesajları güne göre grupla ("Bugün", "Dün"...).
  let lastDay = null;

  return (
    <div className="page chat-page">
      <header className="top-bar chat-header">
        <BackButton />
        <Link to={`/users/${other.id}`} className="chat-header-person">
          <span className="avatar avatar--small" aria-hidden="true">{getInitials(other.name)}</span>
          <span>
            <span className="chat-header-name">{other.name}</span>
            <span className="chat-header-sub">
              {otherTyping ? t("chat.typing") : t(`rating.role.${other.role}`)}
            </span>
          </span>
        </Link>
      </header>

      <Link to={`/rides/${conversation.rideId}`} className="chat-ride">
        🚗 <bdi>{conversation.route}</bdi> · {formatDayLabel(conversation.departureTime)} {formatTime(conversation.departureTime)}
      </Link>

      <main className="chat-messages" ref={listRef} onScroll={handleScroll} aria-live="polite">
        {hasMore && (
          <button type="button" className="link-button chat-older" disabled={loadingOlder} onClick={loadOlder}>
            {loadingOlder ? t("common.loading") : t("chat.loadOlder")}
          </button>
        )}

        {messages.length === 0 && (
          <p className="chat-empty">
            👋 {t(conversation.myRole === "driver" ? "chat.startHintDriver" : "chat.startHintPassenger", { name: other.name })}
          </p>
        )}

        {messages.map((message) => {
          const day = formatDayLabel(message.createdAt);
          const showDay = day !== lastDay;
          lastDay = day;
          return (
            <div key={message.id}>
              {showDay && <p className="chat-day">{day}</p>}
              <div className={`bubble ${message.mine ? "bubble--mine" : "bubble--theirs"}`}>
                <p className="bubble-text">{message.body}</p>
                <span className="bubble-meta">
                  {formatTime(message.createdAt)}
                  {message.mine && (
                    <span
                      className={`bubble-ticks ${message.readAt ? "bubble-ticks--read" : ""}`}
                      title={message.readAt ? t("chat.read") : t("chat.sent")}
                      aria-label={message.readAt ? t("chat.read") : t("chat.sent")}
                    >
                      {message.readAt ? "✓✓" : "✓"}
                    </span>
                  )}
                </span>
              </div>
            </div>
          );
        })}

        {otherTyping && (
          <div className="bubble bubble--theirs bubble--typing" aria-label={t("chat.typing")}>
            <span className="typing-dots"><span /><span /><span /></span>
          </div>
        )}
      </main>

      {conversation.canWrite ? (
        <form className="chat-composer" onSubmit={handleSend}>
          {sendError && <ErrorBox message={sendError} />}
          <div className="chat-composer-row">
            <textarea
              className="chat-input"
              rows={1}
              maxLength={MESSAGE_MAX_LENGTH}
              placeholder={t("chat.placeholder")}
              aria-label={t("chat.placeholder")}
              value={draft}
              onChange={handleDraftChange}
              onKeyDown={handleKeyDown}
            />
            <button
              type="submit"
              className="chat-send"
              disabled={!draft.trim() || sending}
              aria-label={t("chat.send")}
            >
              ➤
            </button>
          </div>
        </form>
      ) : (
        <p className="chat-closed">🔒 {closedText}</p>
      )}
    </div>
  );
}

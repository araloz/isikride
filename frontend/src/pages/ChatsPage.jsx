import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { listChats } from "../api/chats.js";
import { useSocketEvent } from "../realtime/socket.js";
import BottomNav from "../components/BottomNav.jsx";
import Button from "../components/Button.jsx";
import EmptyIllustration from "../components/EmptyIllustration.jsx";
import ErrorBox from "../components/ErrorBox.jsx";
import TripCardSkeleton from "../components/TripCardSkeleton.jsx";
import { formatDayLabel, formatTime, getInitials } from "../utils/format.js";

// Mesajlar: koltuk isteği olan her yolculuk için sürücü ↔ yolcu sohbetleri (GET /api/chats)
export default function ChatsPage() {
  const { t } = useTranslation();
  const [chats, setChats] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  function load() {
    setError("");
    listChats()
      .then((result) => setChats(result.chats))
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }

  useEffect(load, []);
  // Yeni mesaj gelince listeyi tazele (sıralama ve okunmamış sayıları değişir).
  useSocketEvent("chat:message", load);

  return (
    <div className="page page--with-nav">
      <header className="top-bar">
        <h1 className="top-bar-title">{t("chat.title")}</h1>
      </header>

      <section className="sheet sheet--flat">
        {loading && <TripCardSkeleton count={3} label={t("common.loading")} />}

        {!loading && error && (
          <>
            <ErrorBox message={error} />
            <Button variant="secondary" onClick={load}>{t("common.retry")}</Button>
          </>
        )}

        {!loading && !error && chats.length === 0 && (
          <div className="empty-state">
            <EmptyIllustration />
            <p>{t("chat.empty")}</p>
          </div>
        )}

        {!loading && !error && chats.length > 0 && (
          <ul className="chat-list">
            {chats.map((chat) => (
              <li key={chat.bookingId}>
                <Link to={`/chats/${chat.bookingId}`} className="chat-item">
                  <span className="avatar avatar--medium" aria-hidden="true">
                    {getInitials(chat.otherName)}
                  </span>
                  <span className="chat-item-body">
                    <span className="chat-item-top">
                      <strong className="chat-item-name">{chat.otherName}</strong>
                      <span className="tag tag--muted">{t(`rating.role.${chat.myRole === "driver" ? "passenger" : "driver"}`)}</span>
                      {chat.lastMessageAt && (
                        <span className="chat-item-time">{formatTime(chat.lastMessageAt)}</span>
                      )}
                    </span>
                    <span className="chat-item-route">
                      <bdi>{chat.originName}</bdi> {t("trip.arrow")} <bdi>{chat.destinationName}</bdi>
                      {" · "}{formatDayLabel(chat.departureTime)}
                    </span>
                    <span className={`chat-item-last ${chat.unreadCount > 0 ? "chat-item-last--unread" : ""}`}>
                      {chat.lastMessage
                        ? `${chat.lastMessageMine ? `${t("chat.you")}: ` : ""}${chat.lastMessage}`
                        : t("chat.noMessagesYet")}
                    </span>
                  </span>
                  {chat.unreadCount > 0 && (
                    <span className="unread-badge" aria-label={t("chat.unread", { count: chat.unreadCount })}>
                      {chat.unreadCount}
                    </span>
                  )}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <BottomNav />
    </div>
  );
}

import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { AuthProvider } from "./context/AuthContext.jsx";
import Toaster from "./components/Toaster.jsx";
import App from "./App.jsx";
// Çeviriler (i18n) uygulama çizilmeden önce hazır olmalı.
import "./i18n/index.js";
// Leaflet haritalarının kendi stilleri (bizim stillerden ÖNCE yüklenmeli).
import "leaflet/dist/leaflet.css";
import "./styles/variables.css";
import "./styles/global.css";
import "./styles/theme-soft.css";

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <App />
        <Toaster />
      </AuthProvider>
    </BrowserRouter>
  </StrictMode>
);

import React from "react";
import { createRoot } from "react-dom/client";
import "@fontsource/roboto/latin-400.css";
import "@fontsource/roboto/latin-500.css";
import "@fontsource/roboto/latin-700.css";
import "@fontsource/comfortaa/latin-600.css";
import "@fontsource/comfortaa/latin-700.css";
import "./styles.css";
import { BrowserRouter } from "react-router-dom";
import { LangProvider } from "./i18n";
import { CurrencyProvider } from "./lib/currency";
import { SiteProvider } from "./lib/site";
import { AuthProvider } from "./lib/auth";
import { CartProvider } from "./lib/cart";
import App from "./App";

createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <BrowserRouter>
      <LangProvider>
        <CurrencyProvider>
         <SiteProvider>
          <AuthProvider>
            <CartProvider>
              <App />
            </CartProvider>
          </AuthProvider>
         </SiteProvider>
        </CurrencyProvider>
      </LangProvider>
    </BrowserRouter>
  </React.StrictMode>
);

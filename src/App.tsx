import { lazy, Suspense } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import Layout from "./components/Layout";
import Home from "./pages/Home";
import { PortfolioList, PortfolioDetail } from "./pages/Portfolio";
import { ShopList, ShopDetail } from "./pages/Shop";
import { ArticleList, ArticleDetail } from "./pages/Articles";
import Contact from "./pages/Contact";
import Legal from "./pages/Legal";
import NotFound from "./pages/NotFound";
import Cart from "./pages/Cart";
import Checkout from "./pages/Checkout";
import { AccountLayout, Profile, Orders, OrderDetail, Security, SettingsLayout, LanguageSettings } from "./pages/Account";

const AdminApp = lazy(() => import("./admin/AdminApp"));

export default function App() {
  return (
    <Routes>
      <Route path="admin/*" element={<Suspense fallback={null}><AdminApp /></Suspense>} />
      <Route element={<Layout />}>
        <Route index element={<Home />} />
        <Route path="projectos" element={<PortfolioList />} />
        <Route path="projectos/:slug" element={<PortfolioDetail />} />
        <Route path="loja" element={<ShopList />} />
        <Route path="loja/:slug" element={<ShopDetail />} />
        <Route path="artigos" element={<ArticleList />} />
        <Route path="artigos/:slug" element={<ArticleDetail />} />
        <Route path="carrinho" element={<Cart />} />
        <Route path="checkout" element={<Checkout />} />
        <Route path="conta" element={<AccountLayout />}>
          <Route index element={<Navigate to="/conta/configuracoes" replace />} />
          <Route path="encomendas" element={<Orders />} />
          <Route path="encomendas/:number" element={<OrderDetail />} />
          <Route path="encomendas/:number/retorno" element={<OrderDetail />} />
          <Route path="configuracoes" element={<SettingsLayout />}>
            <Route index element={<Profile />} />
            <Route path="seguranca" element={<Security />} />
            <Route path="idioma" element={<LanguageSettings />} />
          </Route>
          <Route path="seguranca" element={<Navigate to="/conta/configuracoes/seguranca" replace />} />
        </Route>
        <Route path="contacto" element={<Contact />} />
        <Route path="privacidade" element={<Legal doc="privacy" />} />
        <Route path="termos" element={<Legal doc="terms" />} />
        <Route path="cookies" element={<Legal doc="cookies" />} />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  );
}

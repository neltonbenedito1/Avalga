import { Hono } from "hono";
import { adminAccountRoutes, publicAdminRoutes } from "./auth";
import { adminAuth } from "./lib";
import { catalogRoutes } from "./crud";
import { productRoutes } from "./products";
import { orderRoutes } from "./orders";
import { reportRoutes } from "./reports";
import { settingsRoutes } from "./settings";
import { siteRoutes } from "./site";
import { gatewayRoutes } from "./gateways";
import { adminNotificationRoutes } from "./notifications";
import { teamRoutes } from "./team";
import type { Env } from "../types";

export const admin = new Hono<Env>();
publicAdminRoutes(admin);          // setup, login, logout, me (sem sessão)
adminAccountRoutes(admin);         // /me/password (tem a sua própria verificação)
admin.use("*", adminAuth);         // tudo o que se segue exige sessão de administração
catalogRoutes(admin);
productRoutes(admin);
orderRoutes(admin);
reportRoutes(admin);
settingsRoutes(admin);
teamRoutes(admin);
siteRoutes(admin);
gatewayRoutes(admin);
adminNotificationRoutes(admin);
admin.all("*", (c) => c.json({ error: "Não encontrado" }, 404));

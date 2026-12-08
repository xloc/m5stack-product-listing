import { createApp, effectScope } from "vue";
import { createCatalog, type Product } from "./catalog";
import catalogUrl from "./data/catalog.json?url";
import App from "./App.vue";
import { createShelfI18n, preferredLocale, useLanguagePreference } from "./i18n";
import "./style.css";

const startupScope = effectScope();
const startupLocale = startupScope.run(() => preferredLocale(useLanguagePreference().value));
startupScope.stop();
const i18n = createShelfI18n(startupLocale);
document.documentElement.lang = i18n.global.locale.value;
const status = document.querySelector("#boot-status");
if (status) status.textContent = i18n.global.t("Loading product catalog…");

async function start() {
  const response = await fetch(catalogUrl);
  if (!response.ok) throw new Error("Could not load the product catalog.");
  const catalog = createCatalog((await response.json()) as Product[]);
  createApp(App, { catalog }).use(i18n).mount("#app");
}

start().catch(() => {
  if (status)
    status.textContent = i18n.global.t(
      "Could not load the product catalog. Refresh the page to try again.",
    );
});

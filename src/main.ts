import { createApp } from "vue";
import { createCatalog, type Product } from "./catalog";
import catalogUrl from "./data/catalog.json?url";
import App from "./App.vue";
import "./style.css";

async function start() {
  const response = await fetch(catalogUrl);
  if (!response.ok) throw new Error("无法载入目录");
  const catalog = createCatalog((await response.json()) as Product[]);
  createApp(App, { catalog }).mount("#app");
}

start().catch(() => {
  const status = document.querySelector("#boot-status");
  if (status) status.textContent = "产品目录加载失败，请刷新页面重试。";
});

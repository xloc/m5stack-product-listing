# M5Stack 产品货架

使用 Vue 3、TypeScript、Tailwind CSS 和 Vite+ 的中文硬件产品目录。产品数据随项目交付，浏览和搜索无需连接商店 API。

## 本地开发

使用 Node.js 24 和 pnpm 11。在仓库根目录运行以下命令，打开终端显示的本地地址。

```sh
pnpm install
pnpm dev
```

## 验证与构建

```sh
pnpm test
pnpm build
pnpm preview
```

构建产物位于 `dist/`。详情页使用哈希链接，静态服务器可以直接提供首页和产品详情。

## 部署到 Cloudflare Workers

根目录的 `wrangler.jsonc` 将 `dist/` 配置为 Worker 的静态资源目录。完成 Cloudflare CLI 登录后，运行 `pnpm run deploy` 即可构建并部署。可先运行 `pnpm build`，再用 `pnpm exec wrangler deploy --dry-run` 在本地验证配置。

使用 Workers Builds 关联 Git 仓库时，Worker 名称设为 `m5stack-product-shelf`，根目录保持在仓库根目录。构建命令填写 `pnpm build`，部署命令填写 `pnpm exec wrangler deploy`。[Cloudflare Workers Builds 配置](https://developers.cloudflare.com/workers/ci-cd/builds/configuration/)

## 产品数据

目录收录同步时 M5Stack 官方商店公开返回的商品，也保留停产条目。一个商品可对应多个销售规格，搜索支持关联的型号。产品分类和功能标签由商店记录、官方文档及精选型号资料整理得出。[M5Stack 商店](https://shop.m5stack.com/collections/all) · [官方产品文档](https://docs.m5stack.com/zh_CN/products)

产品系列可以和产品类型、功能一起筛选。系列依据商店标签和明确的型号名称整理，Atomic 等专用扩展归入对应的主控体系。缺少明确系列的商品归入「其他」。

已知的发布日期按 SKU 对照官方发布历史。发布日期支持从新到旧、从旧到新排序，缺少日期的产品均排在末尾。[M5Stack 产品发布历史](https://docs.m5stack.com/zh_CN/history)

在可访问官方商店与文档的网络环境中运行 `pnpm catalog:sync`，即可用 Python 3 更新 `src/data/catalog.json`。更新脚本先生成完整快照，再替换旧文件。部分产品的中文介绍、精选标签和本地图片路径在 `src/data/featured.json` 中维护，本地实物图位于 `public/products/`。其他产品图片从官方商店 CDN 加载，并按照片分别裁切以突出产品。

更新目录后可用 `pnpm catalog:crop` 刷新裁切数据。此命令需要可访问官方商店和 CDN 的网络环境，以及已安装 Pillow 的 Python 3。

用 `pnpm catalog:localize` 更新英日规格译文。脚本按 SKU 核对官方文档，并对照原始规格检查型号、数值和单位。缺少官方匹配时，可以使用同一产品场景中有一致来源的术语和 `scripts/spec-glossary.json` 中的术语。运行 `pnpm catalog:localize --docs-cache /path/to/cache` 可以复用已下载的文档。

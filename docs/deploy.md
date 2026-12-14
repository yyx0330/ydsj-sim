# 把 APP 部署到手机（三种方式）

网页 APP 的完整功能（「用我的位置」定位、「添加到主屏幕」安装）需要 **HTTPS + 手机访问**。三种方式任选：

## 方式一：GitHub Pages（推荐，免费 HTTPS）

1. 在 GitHub 新建一个仓库（例如 `ydsj-sim`）；
2. 把本目录推上去：
   ```bash
   git init
   git add README.md serve.js serve-https.js docs app
   git commit -m "运动世界位置模拟器"
   git branch -M main
   git remote add origin https://github.com/<你的用户名>/ydsj-sim.git
   git push -u origin main
   ```
3. 仓库 `Settings → Pages → Source` 选 `main` 分支、目录选 `/ (root)`，保存；
4. 等待 1 分钟左右，得到 `https://<你的用户名>.github.io/ydsj-sim/`；
5. 手机浏览器打开该地址（根目录会自动跳转到 `app/`）→ 菜单里点「添加到主屏幕」→ 桌面上就有图标，当 APP 用。

## 方式二：局域网 HTTPS 测试（免部署，立即可用）

电脑与手机连同一 WiFi，在电脑上运行：
```bash
node serve-https.js
```
手机浏览器打开提示的 `https://<电脑IP>:8443`。首次会提示证书不受信任，点「高级 → 继续前往」即可。

## 方式三：其他托管

把 `app/` 目录整个拖到 [Vercel](https://vercel.com) / [Netlify](https://netlify.com) / Cloudflare Pages 即可（均为免费 HTTPS）。

---

## 说明

- `serve.js`：HTTP 预览（`node serve.js`，端口 8080，定位/PWA 不可用）；
- `serve-https.js`：HTTPS 预览（自动生成自签名证书，端口 8443，定位/PWA 可用）。
- GPX 导出、路线生成、动画模拟不需要 HTTPS，纯本地也能用。

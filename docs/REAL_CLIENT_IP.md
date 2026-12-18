# 真實來源 IP：Gateway 設定、部署順序與 contract switch

依據：伺服器端整理的《REAL_CLIENT_IP_CONTRACT》（2026-12-09）第 1 節實際連線路徑與第 3.1 節規格。
API 端配合 figura-api `fix/client-ip-cidr`，讓 `shop.security.client-ip.trusted-proxies` 支援 CIDR。

## 1. 問題

正式機的連線路徑是：tailscaled serve → 私人 Caddy :8183 → gateway nginx → api。
來源 IP 在兩個地方遺失：

- Caddy 沒有設定 `trusted_proxies`；
- gateway 清空了所有轉送標頭。

結果 API 看到的對端都是 gateway 的 backend IP（172.31.9.3），每 IP 的登入限流、登入紀錄、OIDC 限流與 AI 限流，實際上都變成全站共用一個計數。

## 2. Gateway 變更（只影響 `gateway('shop')`，camp 不變）

```nginx
server {
  listen 8080;
  set_real_ip_from 172.16.0.0/12;   # 只有 Docker 網路上的容器（私人 Caddy、沙盒 proxy）能連到 gateway:8080
  real_ip_header X-Real-IP;         # 只看上一層代理設定的 X-Real-IP
  real_ip_recursive off;
  ...
  location /api/        { ... proxy_set_header X-Real-IP $remote_addr; }   # 一律覆寫
  location /__seo/      { ... proxy_set_header X-Real-IP $remote_addr; }
  location = /sitemap.xml { ... proxy_set_header X-Real-IP $remote_addr; }
}
```

- **絕不解析 `X-Forwarded-For`**。`X-Forwarded-For`、`Forwarded`、`X-Forwarded-Proto` 照舊清空。
- 對端不在 172.16.0.0/12 時，訪客自帶的 `X-Real-IP` 一律忽略，`$remote_addr` 就是對端位址。
- 送往 API 的 `X-Real-IP` 永遠由 gateway 自己設定，訪客自帶的值不會原樣送到 API。
- SEO 子請求照舊不帶 Cookie、Authorization。
- gateway 只監聽 IPv4（`listen 8080`），而正式的 Docker 網路沒有啟用 IPv6。IPv6 指的是「訪客位址」這個值：例如 tailnet 的 `fd7a:115c:a1e0::/48`，會原樣傳遞。

### nginx realip 的實際行為（隔離測試觀察，和伺服器契約的假設不同）

只有可信任對端送來的值才會被讀取。以下兩種情況只會發生在上一層代理沒有覆寫、而是附加的時候：

| 可信任對端送來 | gateway 採用 |
|---|---|
| 單一 IP（IPv4 或 IPv6） | 該 IP |
| 非 IP（`unknown`） | 對端位址 |
| 清單 `1.2.3.4, 5.6.7.8` | 最右邊一筆 `5.6.7.8`，也就是最近一層代理加上的值。契約原本預期會忽略整串 |
| 兩行 `X-Real-IP` | 第一行 |

因此**上一層代理必須覆寫 `X-Real-IP`**：Caddy 用 `header_up X-Real-IP {client_ip}`，沙盒 nginx 用 `proxy_set_header X-Real-IP $remote_addr`。兩者都是覆寫，伺服器端的驗收（第 5 節）要包含「訪客自帶 X-Real-IP」這一項。
API 端仍會再檢查一次：只接受單一的 IP literal。

## 3. 受保護路徑與 contract switch

| 路徑 | 是否修改 | 影響 |
|---|---|---|
| `scripts/showcase-publish.py` | **是**（`gateway()`） | recipe digest（`recipe_sha256`）改變。CD 會以 Unreviewed packaging recipe 拒絕，**需要 contract switch 更新 recipe pin** |
| `scripts/showcase-cd-trust.py`、`.homelab/release-assets/**` | 否 | — |
| `package-lock.json` | 否 | — |
| `src/assets/` | 否 | — |
| `scripts/test_gateway_client_ip.py`、`docs/*` | 新增 | 不在 recipe digest 範圍，不影響 CD |

contract switch 流程和 SEO gateway 變更（`docs/SEO_DEPLOYMENT.md`）相同：

1. 伺服器：`cd-contract-switch.py prepare --project shop`；
2. 本人批准；
3. merge；
4. release；
5. `cd-contract-switch.py apply`；
6. 自然 CD。

伺服器的 PRODUCTION_ENABLEMENT_PLAN 第 1、7 節另有 api 加入 `ai`／`egress` 網路的 recipe 變更（第 J 項）。若時間接近，可以和本 PR 一起只做一次 contract switch；本 PR 本身不含那些變更。

## 4. 部署順序（順序很重要）

1. **API**（figura-api `fix/client-ip-cidr`）：
   - 一般程式變更，走自然 CD。
   - 設定沒有改之前，行為完全不變：header 預設空白，trusted-proxies 預設是 loopback。
2. **Gateway**（本 PR）：
   - 經 contract switch 部署。
   - 部署後 API 會收到 `X-Real-IP`，但 API 尚未設定要讀它，所以沒有任何影響。
3. **私人 Caddy :8183**（伺服器 Claude）：
   - `trusted_proxies` 只列 Caddy 各網路的 docker bridge 閘道位址；
   - **同時設定 `trusted_proxies_strict`**。tailscaled serve 會把訪客 IP「附加」到訪客自帶的 `X-Forwarded-For` 後面，而 Caddy 預設取最左邊一筆，那筆可以由訪客偽造。strict 改成由右往左，取第一個不在信任清單裡的位址，也就是 tailscaled 附加的真實 tailnet IP；
   - shop 區塊加 `header_up X-Real-IP {client_ip}`。
   - 範例（global options 的 `servers` 區塊；閘道位址以 `docker network inspect` 的實際值為準）：
     ```caddyfile
     {
         servers {
             trusted_proxies static 172.x.0.1/32 172.y.0.1/32
             trusted_proxies_strict
         }
     }
     ```
   - 驗收要包含「訪客自帶 `X-Forwarded-For: 1.2.3.4` 時，送到 gateway 的 `X-Real-IP` 仍是真實 tailnet IP」。
   - 在這一步完成之前，訪客自帶的 `X-Real-IP` 會經 Caddy 送到 gateway，而 gateway 信任 Caddy。所以**第 4 步一定要在第 3 步之後**。
4. **正式 app.properties**（伺服器 Claude，本人確認）：
   ```
   shop.security.client-ip.header=X-Real-IP
   shop.security.client-ip.trusted-proxies=172.16.0.0/12
   ```
5. **沙盒 proxy**（伺服器 Claude）：
   - `set_real_ip_from <sandbox-edge 子網>`、`real_ip_header CF-Connecting-IP`、`proxy_set_header X-Real-IP $remote_addr`；
   - 限流 key 改成 `$remote_addr`。
   - **沙盒 API 的 header 設定，只能在這一步之後才設定。** nginx 預設會轉送 proxy 沒有覆寫的所有請求標頭，所以在這步之前，訪客自帶的 `X-Real-IP` 會穿過沙盒 proxy 到達 gateway（gateway 信任沙盒 proxy 的 172.x）。沙盒 API 沒設定 header 時，API 會忽略這個值，不受影響。
   - 沙盒每 15 分鐘跟隨正式映像，所以本 PR 部署後，沙盒也會使用新的 gateway；上面這個限制同樣適用。
6. 驗收（契約第 4 節）全部通過後，才開 `shop.security.login-ip-limit.enabled=true`。

### 信任範圍的殘餘風險

`172.16.0.0/12` 信任的是「能連到 gateway:8080 的所有 Docker 容器」，不只是代理，也包含同一網路上的 api、資料庫等容器。外部訪客沒有路徑直接連到這些位址，所以只有在內部容器已被入侵時，才能偽造來源 IP。如果要再縮小範圍，可以在 compose 為 Caddy 與沙盒 proxy 的 edge 網路固定子網，再把 `set_real_ip_from` 改成那個子網（需要再做一次 recipe 變更）。

## 5. 驗證

本機隔離測試：

```powershell
python scripts/test_gateway_client_ip.py
```

- 使用 recipe 鎖定的 nginx 映像，在臨時 Docker 網路上執行；後端是回顯標頭的假 API。不連任何正式環境。
- `--static` 只做設定文字檢查，不需要 Docker。
- 涵蓋以下情境：
  - 可信任對端的 IPv4、IPv6、tailnet IPv6；
  - 偽造 `X-Forwarded-For`／`Forwarded`；
  - 非 IP 值、清單、重複標頭；
  - 不可信任對端偽造 IPv4／IPv6；
  - SSI SEO 子請求與 sitemap；
  - 和 publish 相同的 `nginx -t`（`--network none`）。

本機端到端（2026-12-15）：

- 架構：本 PR 的 gateway 容器，上游接本機 API（`fix/client-ip-cidr`，隔離的 figura_shop_demo）。
- 從可信任網路（扮演 Caddy）執行，15/15 通過：
  - AI 智慧搜尋每 IP 30 次、以圖搜圖每 IP 10 次、OIDC start 每 IP 30 次、顧客登入每 IP 100 次：都依 `X-Real-IP` 分開計數，換一個 IP 不受影響；
  - 偽造 XFF 無法跳脫限流；
  - IPv6 的不同寫法算同一個計數；
  - 登入紀錄顯示 `203.0.113.0/24` 與 `fd7a:115c:a1e0::/48`。
- 從不可信任網路偽造 `X-Real-IP`／`X-Forwarded-For`／`CF-Connecting-IP`／`Forwarded`：登入紀錄顯示的是實際對端 `192.168.251.0/24`。
- 限制：Docker Desktop 上，主機的 API 看到的對端是 127.0.0.1，所以本機設定 `trusted-proxies=172.16.0.0/12,127.0.0.1`。CIDR 比對本身由 API 單元測試涵蓋；正式機的 api 與 gateway 在同一個 Docker 網路，對端是 172.31.x。

伺服器端驗收照契約第 4 節：

- 兩台 tailnet 裝置各自的 100.x 或 fd7a: 位址出現在登入紀錄；
- 自帶 `X-Real-IP`／`X-Forwarded-For`／`CF-Connecting-IP` 都無效；
- 限流以來源分開計數。

## 6. 回退

- **Gateway**：
  - revert 本 PR，再做一次 contract switch。
  - 或者不回退 gateway，只把 API 的 `shop.security.client-ip.header` 改回空白，API 就回到使用對端位址。這比較快，也不需要 contract switch。
- **登入 IP 限流**：關閉 `shop.security.login-ip-limit.enabled`。

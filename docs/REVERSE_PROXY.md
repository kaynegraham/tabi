# Putting Tabi on a domain

The Docker container serves plain HTTP on port 3000. Put a reverse proxy in front of it for HTTPS. Without HTTPS, sign-in only works on `localhost`, and the camera and installing to the home screen are unavailable.

Whatever proxy you use, three things have to match:

1. **The address in `.env`.** Set `APP_URL=https://tabi.example.com`, then run `docker compose up -d`. Changing a setting does not need a rebuild. Email sign-in links come back to this address.
2. **Firebase.** Add `tabi.example.com` under Authentication > Settings > **Authorized domains**, without `https://`.
3. **Google sign-in (optional).** If Google sign-in is turned on, add `https://tabi.example.com` to **Authorized JavaScript origins** on the project's web OAuth client: Google Cloud console > APIs and Services > Credentials. For email and password alone, you can skip this, and leaving Google turned off in Firebase means the Google button shows a clear "not enabled" message.

The proxy should pass on `X-Forwarded-Proto`, which all the ones below do by default. Tabi uses it to know the page was loaded over HTTPS. If your proxy is not trusted to set it, set `TRUST_PROXY=false`.

Tabi sends its own security headers (Content-Security-Policy, HSTS, X-Frame-Options and so on), so leave the proxy's own versions of these off to avoid sending them twice.

## Nginx Proxy Manager

1. **DNS.** Point the name at the machine running the proxy.
   - On your home network only, a local DNS record (in Pi-hole: Local DNS > DNS Records) pointing to the machine's address is enough.
   - To reach it from outside, add an A record at your DNS provider and forward ports 80 and 443 on your router to the machine.
2. **Proxy host.** In the admin page (port 81), go to Hosts > Proxy Hosts > **Add Proxy Host**.
   - **Domain names:** `tabi.example.com`
   - **Scheme:** `http`
   - **Forward hostname / IP:** the address of the machine running Tabi, for example `192.168.1.20`. If both run on the same Docker network, use the container name `tabi` instead.
   - **Forward port:** `3000`
   - Tick **Block common exploits**. **Websockets support** is harmless either way.
3. **SSL tab.**
   - Pick an existing certificate (a wildcard such as `*.example.com` works), or **Request a new SSL certificate**.
   - For a name that is only reachable on your network, Let's Encrypt cannot reach the machine, so tick **Use a DNS Challenge** and give it an API token from your DNS provider.
   - Tick **Force SSL** and **HTTP/2 support**.
   - Leave **HSTS** off, because Tabi sends it.
4. **Advanced tab.** Leave it empty.
5. Save, then open `https://tabi.example.com`. You should see the sign-in page with a padlock.

Once that works, nothing needs to reach port 3000 directly. To stop people on your network from going around the proxy, put Tabi and Nginx Proxy Manager on the same Docker network and remove the `ports` mapping from `docker-compose.yml`.

## Caddy

Caddy gets and renews the certificate by itself.

```caddy
tabi.example.com {
  reverse_proxy 127.0.0.1:3000
}
```

## nginx

```nginx
server {
  listen 443 ssl http2;
  server_name tabi.example.com;
  ssl_certificate     /etc/letsencrypt/live/tabi.example.com/fullchain.pem;
  ssl_certificate_key /etc/letsencrypt/live/tabi.example.com/privkey.pem;

  location / {
    proxy_pass http://127.0.0.1:3000;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
  }
}
```

## Cloudflare Tunnel

Create a public hostname that points to `http://localhost:3000` (or `http://tabi:3000` on the same Docker network). Cloudflare handles the certificate. No ports need to be opened on your router.

## Something not working?

- **"auth/unauthorized-domain" when signing in.** The domain is missing from Firebase Authorized domains (step 2 at the top), or it was added with `https://` or a port.
- **Email sign-in links open the wrong site.** `APP_URL` is not set to the new address, or the container was not restarted after changing it.
- **"Too many redirects".** Both the proxy and something else are forcing HTTPS in a loop. Check the proxy forwards to `http://`, not `https://`.
- **A blank page.** Open the browser console. A CSP error naming a different address usually means an old service worker. Reload once with the developer tools open and "Disable cache" ticked.

# Putting the studio online for your team

Your team signs in at an address like **https://studio.yourcompany.com**. Each person has their own login.
**Admins** add teammates and manage the API keys. **Editors** upload footage, run the steps and make paper edits.
Everyone sees every project, and each project and paper edit shows who made it.

## Why not on the WordPress hosting?

WordPress hosting is built to run PHP websites. This studio needs Python, ffmpeg and jobs that run for hours, and
shared WordPress plans don't allow those. Keep your WordPress plan for your website and use it for one thing here:
**your domain.** You point a subdomain such as `studio.yourcompany.com` at the studio's server, and your website
stays exactly as it is.

## Pick where it runs

| | **A · Cloud server (VPS)** | **B · A computer in your office** |
|---|---|---|
| Best when | Your team works from different places | Everyone works in one office, with footage on a shared drive or NAS |
| Footage | Uploaded through the dashboard (resumable) or copied to the server's disk | Already on the office drive, so nothing is uploaded |
| Cost | Server ~$10–40/month + disk for footage | Free (a machine you already have) |
| Address | https://studio.yourcompany.com | http://office-pc:8765 on the office network |

Uploading is the real trade-off with A: 100 GB of footage takes about 4–5 hours on a 50 Mbps upload connection.
If your team shoots in one place and edits in one office, B is faster.

---

## Option A: cloud server

### 1. Rent a server

Any provider works (DigitalOcean, Hetzner, AWS Lightsail, or a VPS plan from your WordPress host).
Choose **Ubuntu 24.04**, at least **4 vCPU / 8 GB RAM**, plus a storage volume big enough for the footage
you keep at once (e.g. 500 GB). The CPUs matter: the server makes audio files and small proxies from every clip.

### 2. Point your subdomain at it

In your WordPress host's control panel, open DNS settings (cPanel: *Zone Editor*; Hostinger: *DNS / Nameservers*;
GoDaddy: *DNS*). Add a record:

| Type | Name | Value |
|---|---|---|
| A | `studio` | your server's IP address |

### 3. Install Docker on the server

SSH into the server, then:

```bash
curl -fsSL https://get.docker.com | sh
```

```bash
ufw allow OpenSSH && ufw allow 80 && ufw allow 443 && ufw --force enable
```

### 4. Copy the studio onto the server

Copy the `paper-edit-studio` folder to the server, e.g. from your computer:

```bash
scp -r paper-edit-studio root@YOUR_SERVER_IP:/opt/
```

### 5. Configure and start it

```bash
cd /opt/paper-edit-studio && cp .env.example .env && nano .env
```

Set `STUDIO_DOMAIN=studio.yourcompany.com`. If you attached a storage volume for footage, also set
`FOOTAGE_DIR` to where it's mounted (e.g. `/mnt/footage`). Then:

```bash
docker compose up -d --build
```

Caddy gets the HTTPS certificate automatically within a minute or two (the DNS record from step 2 must already work).

### 6. First sign-in

Open https://studio.yourcompany.com. The first person to open it creates the **admin account**, so do this
straight away. Then:

1. **Settings:** paste the API keys and choose the models.
2. **Team:** add each teammate with a temporary password, and send them the address and their login.
   They can change their password under their name, top right.

### Everyday running

- **Footage:** editors drag files into a project. Uploads go in chunks: if the connection drops, drop the same files
  again and they continue where they stopped. For very large shoots, copy footage straight onto the footage volume
  (e.g. with `rsync` or a sync tool) and type the folder name when creating the project.
- **Updates:** copy the new version over the folder, then `docker compose up -d --build`.
- **Backups:** back up `/opt/paper-edit-studio/data`. It holds accounts, keys, transcripts, logs and paper edits.
- **Removing someone:** *Team → Deactivate* signs them out immediately.

---

## Option B: a computer in your office

On the office machine (with the footage drive attached), follow the README install, then start it so others can reach it:

```bash
python run.py --host 0.0.0.0
```

Teammates open `http://<that-computer's-name-or-IP>:8765`. To restrict project folders to the footage drive:

```bash
STUDIO_FOOTAGE_ROOT=/Volumes/Footage python run.py --host 0.0.0.0
```

(On Windows PowerShell: `$env:STUDIO_FOOTAGE_ROOT="D:\Footage"; python run.py --host 0.0.0.0`.)

Plain `http://` is fine inside a trusted office network. For teammates outside the office, use a private network
tool such as Tailscale rather than opening the port to the internet. If you do want a public address, use option A.

## Security notes

- Passwords are stored hashed. Sessions last 30 days and end when a password changes or an account is deactivated.
- Repeated wrong passwords lock that email and IP address out for 15 minutes.
- API keys stay on the server. Editors only see whether a key is set.
- With a footage drive configured, projects can only read folders inside it.

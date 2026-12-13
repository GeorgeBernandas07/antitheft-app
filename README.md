# antitheft-app
Full-stack Anti-Theft security app built with HTML/CSS/JS and Node.js (Express), featuring User ID + OTP authentication, real-time GPS location, front-camera capture, low-battery auto-alerts via Email/WhatsApp, and offline alert queuing.

AntiTheft-App/
├── frontend/
│   ├── index.html       (Login Page)
│   ├── main.html        (Main Dashboard Page)
│   ├── style.css        (Design & Colors)
│   └── app.js           (Battery, GPS, Camera & Offline Logic)
└── backend/
    ├── server.js        (Node.js Server - Email & WhatsApp send panna)
    └── package.json     (Backend libraries details)

Terminal / PowerShell commands
---------------------------------------
1.Project Folder & Dependency Setup (Local)
-------------------------------------------
# Project folder-Ku Ulla poga
cd E:\Projects\anti-theft-project

# Backend folder-ku poga & packages install panna
cd Backend
npm install

# Local server run panni test panna
node server.js

2.Project Folder & Git Verify Pannunga
--------------------------------------
cd E:\Projects\NEW
git --version( running code- git version 2.xx.x)

# GitHub Name & Email Set Pannunga
--------------------------------------
git config --global user.name "Ungal Name"
git config --global user.email "ungal_github_email@gmail.com"

#.gitignore Safety Check (Secrets Block Panna)
.env (passwords/API keys) and node_modules GitHub-ku pogaama irukka idha run pananu
-------------------------------------------------
Set-Content -Path ".gitignore" -Value "node_modules/`nbackend/node_modules/`n.env`nbackend/.env`n.DS_Store" -Encoding UTF8

3.Git Initialize & First Time GitHub Upload
--------------------------------------------
# Project main folder-la Git start panna
git init

# Ella files-ayum stage panna
git add .

# First commit save panna
git commit -m "Initial commit"

# Branch name-a main-nu set panna
git branch -M main

# GitHub repository link connect panna
git remote add origin https://github.com/ UNGA User_NAME/antitheft-app.git

# GitHub-ku upload panna
git push -u origin main

4.Code Update Panna Apram GitHub-ku Push Panna (Live Auto-Deploy)
-----------------------------------------------------------------
git add .
git commit -m "Connect live Render backend URL"
git push

5.Useful Check Commands
-----------------------
# Edhaavadhu file save aagama / push aagama irukka-nu paakka
git status

# GitHub remote URL sariya connect aagirukka-nu check panna
git remote -v

Summary:
--------
Backend: Live on Render https://antitheft-backend-nzjg.onrender.com

Frontend: Live on Vercel https://antitheft-app.vercel.app

Backend: Live on Render https://antitheft-backend-nzjg.onrender.com

Frontend: Live on Vercel https://antitheft-app.vercel.app

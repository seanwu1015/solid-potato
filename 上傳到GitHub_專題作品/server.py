#!/usr/bin/env python3
"""
BallerCave - 輕量多人連線伺服器 (Python 內建標準函式庫，免安裝套件)
支援：
1. 靜態網頁白名單託管 (index.html / styles.css / data.js / logic.js / app.js)
2. 同隊包廂多人即時同步 API (聊天室訊息、即時比分、球員 Box Score 數據與場上關鍵動態)
"""

import json
import os
import socket
import threading
import time
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlparse

PORT = int(os.environ.get("PORT", "8000"))
BASE_DIR = os.path.dirname(os.path.abspath(__file__))

TEAM_SEEDS = {
    "LAL": [
        {"author": "紫金老靈魂 [模擬同隊]", "text": "這波換防終於有把外線守住，接下來穩穩打進禁區就對了！"},
        {"author": "西區看球人 [模擬同隊]", "text": "有人跟我一樣邊吃宵夜邊看這場嗎？在這裡跟同隊一起聊球真的比較不孤單哈哈"},
        {"author": "戰術筆記控 [模擬同隊]", "text": "剛剛那個高低位策應超漂亮，Luka 跟 Kessler 擋拆把對方護框手拉出來了"},
    ],
    "GSW": [
        {"author": "灣區三分雨 [模擬同隊]", "text": "無球跑動終於把空間拉出來了！只要再進一顆外線氣勢就完全回來！"},
        {"author": "大通中心夜風 [模擬同隊]", "text": "平時身邊都沒朋友看球，能在勇士專屬包廂一起討論太爽了"},
        {"author": "小球戰術迷 [模擬同隊]", "text": "Jimmy Butler 跟 Curry 的雙人配合節奏很好，籃板卡位再提醒一下就行"},
    ],
}

TEAM_PLAYERS = {
    "LAL": [
        {"num": "77", "name": "Luka Doncic", "pos": "G/F", "pts": 33, "reb": 9, "ast": 10, "fgm": 11, "fga": 21},
        {"num": "15", "name": "Austin Reaves", "pos": "G", "pts": 21, "reb": 4, "ast": 6, "fgm": 7, "fga": 14},
        {"num": "14", "name": "Walker Kessler", "pos": "C", "pts": 14, "reb": 12, "ast": 2, "fgm": 6, "fga": 9},
    ],
    "GSW": [
        {"num": "30", "name": "Stephen Curry", "pos": "G", "pts": 31, "reb": 5, "ast": 7, "fgm": 11, "fga": 21},
        {"num": "10", "name": "Jimmy Butler III", "pos": "F", "pts": 22, "reb": 6, "ast": 6, "fgm": 8, "fga": 15},
        {"num": "23", "name": "Draymond Green", "pos": "F", "pts": 9, "reb": 9, "ast": 8, "fgm": 4, "fga": 7},
    ],
    "BOS": [
        {"num": "0", "name": "Jayson Tatum", "pos": "F", "pts": 30, "reb": 9, "ast": 5, "fgm": 10, "fga": 20},
        {"num": "13", "name": "Paul George", "pos": "G/F", "pts": 23, "reb": 6, "ast": 4, "fgm": 8, "fga": 17},
        {"num": "9", "name": "Derrick White", "pos": "G", "pts": 16, "reb": 4, "ast": 6, "fgm": 6, "fga": 11},
    ],
    "NYK": [
        {"num": "11", "name": "Jalen Brunson", "pos": "G", "pts": 31, "reb": 3, "ast": 8, "fgm": 11, "fga": 22},
        {"num": "32", "name": "Karl-Anthony Towns", "pos": "C", "pts": 24, "reb": 11, "ast": 3, "fgm": 8, "fga": 15},
        {"num": "25", "name": "Mikal Bridges", "pos": "F", "pts": 17, "reb": 4, "ast": 3, "fgm": 7, "fga": 13},
    ],
    "DEN": [
        {"num": "15", "name": "Nikola Jokic", "pos": "C", "pts": 28, "reb": 14, "ast": 11, "fgm": 11, "fga": 18},
        {"num": "27", "name": "Jamal Murray", "pos": "G", "pts": 22, "reb": 4, "ast": 7, "fgm": 8, "fga": 17},
        {"num": "32", "name": "Aaron Gordon", "pos": "F", "pts": 16, "reb": 7, "ast": 3, "fgm": 7, "fga": 11},
    ],
    "DAL": [
        {"num": "32", "name": "Cooper Flagg", "pos": "F", "pts": 24, "reb": 8, "ast": 4, "fgm": 9, "fga": 17},
        {"num": "11", "name": "Kyrie Irving", "pos": "G", "pts": 27, "reb": 4, "ast": 6, "fgm": 10, "fga": 19},
        {"num": "25", "name": "P.J. Washington", "pos": "F", "pts": 15, "reb": 7, "ast": 2, "fgm": 6, "fga": 12},
    ],
    "OKC": [
        {"num": "2", "name": "Shai Gilgeous-Alexander", "pos": "G", "pts": 32, "reb": 5, "ast": 7, "fgm": 11, "fga": 20},
        {"num": "7", "name": "Chet Holmgren", "pos": "C", "pts": 20, "reb": 10, "ast": 3, "fgm": 8, "fga": 14},
        {"num": "8", "name": "Jalen Williams", "pos": "F", "pts": 21, "reb": 5, "ast": 5, "fgm": 8, "fga": 16},
    ],
    "SAS": [
        {"num": "1", "name": "Victor Wembanyama", "pos": "C", "pts": 28, "reb": 12, "ast": 4, "fgm": 10, "fga": 19},
        {"num": "2", "name": "Dylan Harper", "pos": "G", "pts": 19, "reb": 4, "ast": 6, "fgm": 7, "fga": 15},
        {"num": "3", "name": "Keldon Johnson", "pos": "F", "pts": 15, "reb": 6, "ast": 2, "fgm": 6, "fga": 12},
    ],
    "MIN": [
        {"num": "5", "name": "Anthony Edwards", "pos": "G", "pts": 29, "reb": 6, "ast": 5, "fgm": 10, "fga": 21},
        {"num": "1", "name": "LaMelo Ball", "pos": "G", "pts": 23, "reb": 5, "ast": 9, "fgm": 8, "fga": 18},
        {"num": "27", "name": "Rudy Gobert", "pos": "C", "pts": 13, "reb": 13, "ast": 1, "fgm": 6, "fga": 8},
    ],
}

DEFAULT_PLAYERS = [
    {"num": "1", "name": "主隊當家王牌", "pos": "F", "pts": 26, "reb": 7, "ast": 6, "fgm": 9, "fga": 18},
    {"num": "0", "name": "先發組織主控", "pos": "G", "pts": 19, "reb": 4, "ast": 9, "fgm": 7, "fga": 14},
    {"num": "33", "name": "禁區防守核心", "pos": "C", "pts": 15, "reb": 11, "ast": 2, "fgm": 6, "fga": 10},
]

DEFAULT_SEEDS = [
    {"author": "主隊死忠迷 [模擬同隊]", "text": "這球防守輪轉超積極！大家繼續保持這個專注度！"},
    {"author": "孤獨看球轉正 [模擬同隊]", "text": "平時自己看球都沒人可以分享，進來主隊包廂終於有伴了"},
    {"author": "板凳分析師 [模擬同隊]", "text": "教練這波暫停叫得很及時，把對面的反攻節奏切斷了"},
]

PLAY_MESSAGES = {
    "LAL": ["湖人快攻一條龍爆扣得分！", "關鍵底角三分命中！", "精彩追魂鍋封阻對手反擊！"],
    "GSW": ["LOGO 三分線外拔起空心入網！", "連續傳導找到底線空檔上籃得手！", "關鍵抄截發動快攻，三分冷箭命中！"],
    "DEFAULT": ["主隊投進關鍵三分球！", "精彩抄截反快攻雙手灌籃！", "高難度後仰跳投命中！"],
}

MATCH_INITIAL_SCORES = {
    "LAL": (108, 106),
    "GSW": (108, 106),
    "BOS": (84, 81),
    "NYK": (84, 81),
    "DEN": (99, 101),
    "DAL": (99, 101),
}

ROOMS_LOCK = threading.Lock()
ROOMS = {}
NEXT_MSG_ID = 1


def now_hms():
    return time.strftime("%H:%M:%S")


def next_id():
    global NEXT_MSG_ID
    mid = NEXT_MSG_ID
    NEXT_MSG_ID += 1
    return mid


def get_or_init_room(team_id):
    team = (team_id or "LAL").upper()
    if team in ROOMS:
        return ROOMS[team]

    seeds = TEAM_SEEDS.get(team, DEFAULT_SEEDS)
    msgs = [
        {
            "id": next_id(),
            "type": "system",
            "author": "系統",
            "clientId": "server",
            "time": now_hms(),
            "text": f"已進入【{team}】多人連線主隊包廂，同房球友留言與賽況即時同步。",
        }
    ]
    for s in seeds:
        msgs.append({
            "id": next_id(),
            "type": "fan",
            "author": s["author"],
            "clientId": "sim",
            "time": now_hms(),
            "text": s["text"],
        })

    base_players = TEAM_PLAYERS.get(team, DEFAULT_PLAYERS)
    players = [dict(p) for p in base_players]
    home_score, away_score = MATCH_INITIAL_SCORES.get(team, (86, 83))
    plays = PLAY_MESSAGES.get(team, PLAY_MESSAGES["DEFAULT"])

    ROOMS[team] = {
        "teamId": team,
        "homeScore": home_score,
        "awayScore": away_score,
        "playCursor": 0,
        "lastUpdatedPlayerIdx": -1,
        "players": players,
        "pbpItems": [{"time": now_hms(), "text": plays[0]}],
        "messages": msgs,
        "clients": {},
    }
    return ROOMS[team]


def prune_clients(room):
    cutoff = time.time() - 12.0
    stale = [cid for cid, ts in room["clients"].items() if ts < cutoff]
    for cid in stale:
        del room["clients"][cid]


class BallerCaveHandler(SimpleHTTPRequestHandler):
    ALLOWED_STATIC_FILES = {
        "/": "index.html",
        "/index.html": "index.html",
        "/styles.css": "styles.css",
        "/data.js": "data.js",
        "/logic.js": "logic.js",
        "/app.js": "app.js",
    }

    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=BASE_DIR, **kwargs)

    def end_headers(self):
        self.send_header("Cache-Control", "no-store, no-cache, must-revalidate")
        super().end_headers()

    def send_json(self, status_code, payload):
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status_code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def read_json_body(self):
        length = int(self.headers.get("Content-Length", "0"))
        if length <= 0 or length > 65536:
            return {}
        raw = self.rfile.read(length)
        return json.loads(raw.decode("utf-8"))

    def do_GET(self):
        parsed = urlparse(self.path)
        if parsed.path == "/api/health":
            self.send_json(200, {"ok": True, "mode": "python-live"})
            return

        if parsed.path == "/api/room":
            qs = parse_qs(parsed.query)
            team_id = (qs.get("team", ["LAL"])[0] or "LAL").upper()
            client_id = (qs.get("clientId", [""])[0] or "").strip()
            with ROOMS_LOCK:
                room = get_or_init_room(team_id)
                if client_id:
                    room["clients"][client_id] = time.time()
                prune_clients(room)
                snapshot = {
                    "teamId": room["teamId"],
                    "homeScore": room["homeScore"],
                    "awayScore": room["awayScore"],
                    "onlineRealCount": len(room["clients"]),
                    "lastUpdatedPlayerIdx": room["lastUpdatedPlayerIdx"],
                    "players": room["players"],
                    "pbpItems": room["pbpItems"][-10:],
                    "messages": room["messages"][-80:],
                }
            self.send_json(200, snapshot)
            return

        target_file = self.ALLOWED_STATIC_FILES.get(parsed.path)
        if not target_file:
            self.send_json(404, {"error": "Not found"})
            return

        self.path = "/" + target_file
        super().do_GET()

    def do_POST(self):
        parsed = urlparse(self.path)
        try:
            data = self.read_json_body()
        except Exception:
            self.send_json(400, {"error": "Invalid JSON"})
            return

        team_id = (data.get("teamId") or "LAL").upper()

        if parsed.path == "/api/room/message":
            text = str(data.get("text") or "").strip()
            if not text:
                self.send_json(400, {"error": "Empty message"})
                return
            msg_type = str(data.get("type") or "fan")
            if msg_type not in ("fan", "helper", "system"):
                msg_type = "fan"
            author = str(data.get("author") or "主隊球迷")[:24]
            client_id = str(data.get("clientId") or "")[:40]
            with ROOMS_LOCK:
                room = get_or_init_room(team_id)
                if client_id:
                    room["clients"][client_id] = time.time()
                msg = {
                    "id": next_id(),
                    "type": msg_type,
                    "author": author,
                    "clientId": client_id,
                    "time": now_hms(),
                    "text": text[:200],
                }
                room["messages"].append(msg)
                if len(room["messages"]) > 80:
                    room["messages"] = room["messages"][-80:]
            self.send_json(200, {"ok": True, "message": msg})
            return

        if parsed.path == "/api/room/play":
            with ROOMS_LOCK:
                room = get_or_init_room(team_id)
                players = room["players"]
                idx = room["playCursor"] % len(players)
                p = players[idx]
                pts_gain = 3 if room["playCursor"] % 2 == 0 else 2
                p["pts"] += pts_gain
                p["fgm"] += 1
                p["fga"] += 1
                players[(idx + 1) % len(players)]["ast"] += 1
                room["lastUpdatedPlayerIdx"] = idx

                if team_id in ("GSW", "NYK", "DAL"):
                    room["awayScore"] += pts_gain
                else:
                    room["homeScore"] += pts_gain

                plays = PLAY_MESSAGES.get(team_id, PLAY_MESSAGES["DEFAULT"])
                play_text = plays[room["playCursor"] % len(plays)]
                room["playCursor"] += 1

                pbp_text = f"{play_text}（{p['name']} {p['pts']} 分）"
                ts = now_hms()
                room["pbpItems"].append({"time": ts, "text": pbp_text})
                if len(room["pbpItems"]) > 20:
                    room["pbpItems"] = room["pbpItems"][-20:]

                msg = {
                    "id": next_id(),
                    "type": "system",
                    "author": "賽況動態",
                    "clientId": "server",
                    "time": ts,
                    "text": pbp_text,
                }
                room["messages"].append(msg)
                if len(room["messages"]) > 80:
                    room["messages"] = room["messages"][-80:]
            self.send_json(200, {"ok": True})
            return

        self.send_json(404, {"error": "Not found"})

    def log_message(self, format, *args):
        pass


def main():
    class DualStackServer(ThreadingHTTPServer):
        address_family = socket.AF_INET6

        def server_bind(self):
            try:
                self.socket.setsockopt(socket.IPPROTO_IPV6, socket.IPV6_V6ONLY, 0)
            except Exception:
                pass
            super().server_bind()

    try:
        server = DualStackServer(("::", PORT), BallerCaveHandler)
    except Exception:
        server = ThreadingHTTPServer(("0.0.0.0", PORT), BallerCaveHandler)

    print(f"BallerCave 連線伺服器已啟動：http://localhost:{PORT}")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\n伺服器已安全關閉。")
        server.server_close()


if __name__ == "__main__":
    main()

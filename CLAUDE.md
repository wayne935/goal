# Goal 成就板：給 Claude 的專案說明

自我鼓勵的成就系統：打卡、LeetCode 判題、XP / 等級 / 代幣 / 徽章、獎勵商店、惡習 Boss，網頁 + Android App + 桌面小工具，Supabase 雲端同步。
使用者是 Wayne（寫 LeetCode、做 LLM 研究、練貝斯、學西洋棋），介面全部是繁體中文。

**接下來要做什麼：看 `NEXT.md`。** 功能清單與進度在 `ROADMAP.md`，設計理由與數值在 `PLAN.md`，資安注意事項在 `SECURITY.md`。

## 這個 repo 和使用者電腦的關係
- `wayne935/goal`（公開）是完整專案，**main 的根目錄同時是 GitHub Pages 網站**（https://wayne935.github.io/goal/）和 Android App 自動更新的來源。
- 使用者電腦上的工作資料夾是 `G:\我的雲端硬碟\Claude\Goal`（Google 雲端硬碟），裡面另外有私人資料：`data/`（紀錄）、`inbox/`（AI 判題結果、題單）、`env.txt`。**這些永遠不能進 repo**，`.gitignore` 已排除。
- 在雲端 session 改完後，使用者要把變更拉回 Goal 資料夾；結束時在回覆裡列出改了哪些檔案。

## 發佈規則（重要）
- **推到 main = 立刻上線**：Pages 一兩分鐘內更新，手機 App 下次開啟就會下載。開發請在分支上做，測過再合併到 main。
- 每次修改 `index.html`：`const APP_BUILD = N;` +1，`version.json` 的 `build` 改成同一個數字（App 比對兩者，不一致就不更新）。`android-app/www/` 是建置時才複製的，不用手動同步。
- 只改網頁時不用重新建置 App。改了 `android-app/` 的原生程式（Java、小工具 XML）時：`GoalUpdater.NATIVE_VERSION`（目前 7）+1，`version.json` 的 `minNative` 改成同一個數字，並告訴使用者要執行 `build-android.bat` 重新建置。
- 更新 `ROADMAP.md` 的狀態與「執行紀錄」（日期 + build + 一句話）。
- 改了使用者看得到或用得到的東西，要由沒寫這段程式的 agent 實際操作過、附截圖才算完成：照 `.claude/skills/verify-goal/SKILL.md` 做。新的按鈕、表單、選項要寫進 `verify/features.md`（`node sync/test/verify-list-test.mjs` 會檢查）。

## 架構（全部在單一 `index.html`）
- **Event sourcing**：`state.events` 是唯一的真相，XP、代幣、徽章進度、Boss 血量全部由 `compute()` 推算；刪除事件後數字會自動回推。新功能也要這樣做，不要另外存計算結果。
- 事件類型：`leetcode`、`habit`、`custom`、`redeem`、`restraint`（忍住）、`relapse`（犯了）、`contract_open`（承諾契約）、`freeze_buy`（保護卡）、`cheer`（加油：收到的有 `from`、送出的有 `to`）、`party_reward`（共同 Boss 獎勵）、`party_quest`（每週隊伍任務）、`gift_send` / `gift`（送禮 / 收到禮物）、`witness_verdict`（契約見證結果）、`group_focus`（一起專注的團隊獎勵）、`focus`（鎖機專注 / 宵禁，`kind` + `result`）、`gate`（分心 App 放行）、`chest_open`（寶箱，`day`）、`cosmetic_buy`（外觀）、`journal`（日記，`day`、`words`、`mood`、`tags`，內容在加密的 `enc`）、`couple`（情侶隊的獎勵，`act` = share / reply / answer、`day`，id 固定是 `cp-<act>-<day>`）、`watch`（影劇心得：`day`、`media` = movie / tv、`title`、`tmdb`、`season`、`episode`、`rating` 1～10 半星制、`review` 明文、`words`、`with` = 一起看的）、`expense`（記帳：`day`、`amount` 整數台幣、`cat` = `ECATS` 的 key、`note`；`amount` 0 = 那天沒花錢、沒有 `cat`）。新增類型要同時改：`compute()`、`validEvent()`、`normalize()`（給 inbox / AI 用）、`eventTitle()` / `eventIcon()`。`cheer`、`party_reward`、`party_quest`、`gift_send`、`gift`、`witness_verdict`、`group_focus`、`chest_open`、`cosmetic_buy`、`journal`、`couple`、`watch`、`expense` 只由網頁自己產生，`focus`、`gate` 只由原生端產生（`drainWidgetQueue()` 直接用 `validEvent()` 收），`normalize()` 故意都不接受。
- 設定類資料（`habits`、`rewards`、`bosses`、`settings`、`problems`、`unlocked`）放在 `goal_meta` 同步：新增欄位要加進 `metaPayload()`、`syncNow()` 的拉取合併、`mergeState()`（備份匯入）、`migrate()`，並寫一個 `validXxx()` 檢查函式。舊版 App 推上來的設定可能缺欄位，缺的時候保留本機的。
- 一天從凌晨 `dayStartHour`（預設 4）點開始：日期一律用 `dayKey(ts)` / `todayKey()`，不要用原生 Date 的日期。
- 慶祝動畫：`celebrations` 佇列 + `showNextCelebration()`（徽章 `badge`、升級 `level`、打倒 Boss `boss`、季節 Boss `sboss`、寶箱 `chest`、Health Connect `health`、共同 Boss `party`）。每台裝置「看過了沒」記在 localStorage（`goal.levelSeen`、`goal.bossSeen`…），第一次看到的東西只記錄不播放。**跨裝置的「播過了」在 `state.seen`（build 26，`goal_meta` 同步、取大的合併）**：新的慶祝要播之前看 `seenN(key)`、播完 `markSeen(key, n)`；`checkUnlocks()` 在 `levelReady`（開機同步完）之前不做事。
- 每日任務、每週目標、Boss 打倒獎勵都是在 `compute()` 裡加到當天的 bonus。
- 主要常數在檔案開頭：`DEFAULT_HABITS`、`DIFF`、`QUEST_POOL`、`WEEK_GOALS`、`BOSS`、`ACH`（徽章，`v: s => ...` 從 `compute()` 的結果取值，`legend: true` 是傳說級）。
- **啟動流程（build 25）**：`#splash` 蓋著時跑 `bootLocal()`（只放本機就有、很快的東西，最多等 `BOOT.max`），畫一次完整畫面後 `reveal()`；要等網路或比較慢的一律放在 `reveal()` 之後。`booting` 時慶祝動畫先排隊。背景更新用 `render(QUIET)`（HTML 沒變就不重畫），使用者操作後用 `render()`。字體的 `<link>` 是 `media=print` 載好才套用，不要改回會擋畫面的寫法。
- Android 橋接：`IS_NATIVE`、`nat(method, opts)` 呼叫 `GoalWidgetPlugin.java`；小工具資料由 `pushWidget()` 送出，小工具的打卡由 `drainWidgetQueue()` 收回。
- **鎖手機（build 9）**：原生端 `GuardState.java` 是規則的來源（專注、宵禁、分心 App 放行、守護服務開著的時段），事件走 GoalStore 佇列並直接上傳雲端；網頁用 `pushGuard()` 送設定（`state.settings.guard`，`validGuard()`）、`refreshGuard()` 讀狀態（`guard` 物件，不進 `state`）。習慣的 `log`（`manual` / `focus` / `both`）決定能不能用按的：`logMode(h) === 'focus'` 的習慣在 `logHabit()`、`normalize()`、小工具都會被擋，只有 `focus` 事件能記。懲罰算法 `focusPenalty()`，緊急解鎖的事件 `locked()` 不能刪。
- **日記（build 22）**：標題和內文用日記密碼加密（`jSeal()` / `jDecrypt()`），網頁其他地方只能用明文的 `day` / `words` / `mood` / `tags`，不要把內文放進事件的其他欄位或 `partyDayRows()`。金鑰 `state.jkey` 在 `goal_meta` 同步、合併用 `pickJkey()`（不看 `metaAt`）；這台裝置的金鑰在 IndexedDB。寫日記畫面 `.jwv` 放在 `#view` 外面，`render()` 不會打斷輸入。每日任務加新任務要給 `since`（`questsFor()` 用雜湊挑任務，池子變大會改到以前的日子、讓寶箱失效）。
- **10 秒日記（build 37）**：只點心情和標籤的紀錄是 `journal` 事件加 `quick: 1`、`words: 0`，一樣有加密的空白 `enc`；不給分、不算「有紀錄」。`quickSave()` 回傳有沒有真的存到，日記鎖著或沒設密碼時 `quickRow()` 不能顯示表情按鈕，「已記下」只能從 `state.events` 判斷。寫了字要存成**新的一筆**再刪掉 quick 那筆，不能原地改（別台離線改心情會蓋掉內文）。算日記篇數、回憶時要排除 `quick`。
- **簡單模式（build 38）**：`settings.simple`（true / false = 使用者自己切的；日期字串 = 新的人在引導選的，帳號更早就有紀錄時不算數），一律用 `isSimple()` 判斷。只能影響畫面，**`compute()` 不能看它**。會扣代幣或會過期的東西（進行中的契約、沒開的寶箱）收起來時也一定要看得到。
- **情侶的每週回顧（build 39）**：`coupleWeek()` 只從 `coupleIndex()` 和 `party.days` 的心情整理，不能讀 `state.events`、不上傳任何東西。語氣是一起回顧：數字一律兩個人合計，不能分開算誰寫了幾篇，也不提誰沒寫、誰心情不好。
- **習慣以前的分數（build 40）**：改 `xp` / `coins` / `dailyMax` / `cat` 或刪除之前一定要先呼叫 `keepHabitWas()`（刪除用 `dropHabit()`），舊值記在 `settings.habitWas`，`compute()` 用 `habitAt(id, ts)` 找打卡當時的分數。只要名稱、圖示時用 `habitAny(id)`（刪掉的也找得到）。
- **雲端同步（build 26）**：`runSync()` 先把事件和設定全部拿到，再一次併進當下的 `state`（`mergeCloudRows()`、`mergeCloudMeta()` 裡不能有 `await`，不然等待時的打卡會被蓋掉）；先推設定再推事件；設定用 `canon()` 跟雲端比，不一樣就推。換 build、隔 24 小時、按「立即同步」會整份重新核對（所以新增事件類型一定要加 `APP_BUILD`）。只有使用者真的改設定才呼叫 `touchMeta()`，程式自己填的預設值不要。手機原生端自己上傳的紀錄（`NATIVE_SRC`）可能比刪除還晚到，推過墓碑又出現時只有帶 `undoAt` 的才算復原。改同步後跑 `node sync/test/sync-two-devices-test.mjs`。
- 雲端：Supabase（`SB` 常數，publishable key 本來就公開，靠 RLS 保護），資料表見 `sync/supabase-setup.sql`。
- **本機紀錄屬於某一個帳號**（`state.owner`，build 8）：`bindAccount()` 在開機與登入時檢查，換另一個帳號登入時把目前的 `state` 收進 localStorage `goal.v1@<帳號 id>`、換成新帳號自己的紀錄；`syncNow()` 只在 `state.owner === myUid()` 時同步，連結的 Goal 資料夾也只給 `data/goal-data.json` 裡記的那個帳號讀寫（`folderMine()`）。新增同步路徑時要守住這條規則，不然會把一個人的紀錄傳到另一個帳號。
- 隊友副本：資料表與政策在 `sync/party-setup.sql`（build 20 的聊天、送禮、戳一下、見證人在 `sync/party-v2.sql`，沒執行時 `party.v2 = false`、功能自動隱藏；build 21 的一起專注在 `sync/party-v3.sql`，`party.v3`；build 23 的情侶隊在 `sync/party-v4.sql`，`party.v4`；build 24 的一起看的片和片單在 `sync/party-v5.sql`，`party.v5`）（雲端 session 不能動資料庫，SQL 要使用者自己到 SQL Editor 執行）。網頁的所有隊伍 API 都包在 `partyApi`；隊伍資料（別人的資料）放在記憶體的 `party` 物件與 localStorage `goal.party`，**不進 `state`、也不進 `goal_meta`**。隊友只讀得到 `goal_party_days` 的每日摘要（`partyDayRows()` 在本機算好上傳），從雲端拉回來的一律經過 `validParty*()` / `validCheer()`，名字一律 `esc()`。共同 Boss 由 `partyBoss()` 在前端推算。
- **情侶隊（build 23）**：`goal_parties.kind`（`friends` / `couple`）和 `since`（紀念日），`isCouple()`、`partner()`、`partyCap()`。交換日記 = 按「分享」時把那一篇日記的**明文**複製到 `goal_exchange`（`cpShare()` / `cpUnshare()`，upsert 用 `on_conflict=author,entry_id`），自己的日記事件本身不改、仍然加密；分享狀態只看雲端（`party.shared` 來自 `partyApi.myShared()`）。對方的日記、回覆、每日一問的答案只放在記憶體（`saveParty()` 不存），一律經過 `validExchange()` / `validReply()` / `validAnswer()` 和 `esc()`。每日一問的題目 `QUESTIONS[qOf(day)]`（答案記 `qid`，加題目不會改到以前的答案），兩人都答了才看得到對方的（RLS 擋）。心情只在情侶隊、`settings.coupleMood !== false` 時放進 `goal_party_days.mood`。玫瑰外觀 `couple: true`，用 `ownsTheme()` 判斷。
- **影劇心得（build 24）**：TMDB 的金鑰不在網頁裡，放在使用者 Supabase 的 Edge Function `tmdb`（原始碼 `sync/tmdb-function.ts`，secret `TMDB_KEY`，關掉 Verify JWT、函式自己用 `/auth/v1/user` 檢查登入，只放行搜尋和電影 / 影集資料的路徑）；網頁用 `tmdbApi` 呼叫，回來的資料經過 `validTmdbItem()` / `validTmdbSeasons()`，海報只收 `posterOk()` 的路徑、組成 `image.tmdb.org` 網址（CSP `img-src` 有開）。獎勵在 `compute()`：心得滿 `WATCH.min` 字、每部電影 / 每一季（`watchKey()`）一次、一天最多 `WATCH.daily` 部，不算「有紀錄」。寫心得畫面 `.wwv` 跟日記一樣放在 `#view` 外面（`ww` 狀態、`wwOpen()` / `wwForm()` / `wwSave()`）。情侶隊的「一起看的」= 存檔時把那一筆複製到 `goal_watch_together`（`cwShare()` / `cwUnshare()`，upsert `on_conflict=user_id,media,tmdb,season`），兩個人都寫了同一部（同一季）才讀得到對方的（RLS + `goal_watched()`），還沒寫的人只能從 `goal_watch_titles()` 知道對方看了哪部；對方的心得 `party.wRows` 只放記憶體（`saveParty()` 不存），片單 `party.wList`，都經過 `validWatchRow()` / `validWatchTitle()` / `validWatchItem()`。頁尾要保留 TMDB 標示（`tmdbCredit()`，TMDB 使用條款要求）。

- **記帳（build 27）**：獎勵只看「那天有沒有記」、跟金額無關（記「沒花錢」也給），不要改成跟金額掛勾。數字在 `expenseStats()`（`S.expense`），每月預算是 `settings.budget`（`validSettings()` 檢查），進度在 `budgetInfo()`。金額和備註不能放進 `partyDayRows()` 或可以分享的回顧圖。記帳畫面借用 `wwShell()`，分類按鈕本身是 submit（`spSave(f, e.submitter)`），表單第一顆是看不見的 submit，擋掉按 Enter 亂存。「今天」頁最上面的 `lifePanel()` 是日記、影劇、記帳的入口。

- **日記照片（build 43）**：`journal` 事件多了 `photos: [編號]`（最多 3 個，`photosOk()`、`photosOf()`），照片在 Supabase Storage `goal-photos`（`sync/party-v7.sql`；沒執行時 `photosOn()` 是 false、不能加照片，已經有的照樣顯示）。`<id>/d/` 是用日記金鑰加密的，`<id>/s/` 是分享用的明文，只有 `phShare()` 能寫。刪照片一律用 `phDrop()` 排隊，不要直接刪（要能復原）。畫面用 `phRow()` 產生、`fillPhotos()` 補圖，不要把 `blob:` 網址寫進 HTML 字串。只放照片沒寫字也算一篇日記（不給分）。編輯日記的程式要保留或明確換掉 `photos`。
- **情侶一起記帳（build 41）**：`expense` 事件多了 `split`（`{ party, with, by, total, owed, at }`，`splitOk()`），`amount` 是自己分攤的那一份、可以是 0，所以判斷「沒花錢」一律看有沒有 `cat`，不要看 `amount`。有 `split` 的由 `moneyPush()` 複製到 `goal_shared_expenses`（`sync/party-v6.sql`，`party.v6`，沒執行時 `canSplit()` 是 false、整個隱藏）；傳過哪些記在 localStorage `goal.moneySent@<帳號>`，只有 `state.deleted` 裡有的才能當成刪掉。餘額只用雲端的 `goal_shared_balance()`，不另外存。對方的明細 `party.money` 只放記憶體、經過 `validMoney()`；`src` = 從對方那筆「記進我的帳」。不進 `partyDayRows()` 和共同時間軸。

- **生活時間軸（build 28）**：`viewLife()`，`lifeIndex()` 每次從 `state.events` 整理成一天一筆（不另外存），`dayCard()` 畫一張卡，`memories()` 找以前的今天（有日記、影劇或徽章才算，月底沒有同一天就跳過）。日記內容用 `.jent[data-jid]` 交給 `fillJournal()` 解密。新增生活類事件時要加進 `lifeIndex()` 和 `dayCard()`。

- **速度（build 34）**：「今天」頁每次重畫都會跑的東西不要呼叫 `lifeIndex()`（會整理全部紀錄），回憶用 `memIndex()`。

- **第一次使用的引導（build 33）**：`introStep()` 只看紀錄和設定是不是全新的，登入的人要等第一次完整同步（`state.sync.fullAt`）才判斷；不能用 `metaAt` 判斷（第一次同步會自己填）。進度在 `state.seen.intro`。每日任務和每週目標包不包含解題看 `settings.codeDays`（`[{ d, on, i }]`，從那一天起生效），一律用 `codeOn(day)`、`codeWeek(wk)` 判斷、`setCode()` 修改；習慣一律用 `dropHabit()` 刪，任務用 `hadHabit(id, day)` 判斷（`settings.goneHabits`）。會影響任務的設定都要這樣記日期，不然以前拿到的獎勵和寶箱會變。

- **好幾天沒來（build 45）**：`welcomeNote()` 在 `AWAY.min` 天沒紀錄時出現（登入的人要等 `levelReady`），出現時不要再放別的催促提示；語氣不提「斷了」「漏了幾天」。`nudgesToMe(tk, S)` 算上次有紀錄之後收到的全部。通知權限沒開由 `notifyNote()` 提醒。原生端有 `guard.status.inbox` 才會背景檢查隊伍消息，網頁用 `inboxSeen()` 告訴它看到哪裡；新增會通知的東西時兩邊都要改。

- **有人找你時通知（NATIVE_VERSION 7）**：`Inbox.java` 每 20 分鐘（`setAndAllowWhileIdle`，半夜 0～8 點不檢查）用自己的登入讀雲端，看到哪裡記在 `goal_inbox` 的 `at_<帳號 id>`（雲端時間字串直接比大小）。留言以外不顯示內容。`GuardState.notifyReminder()` 在 `awayDays()` ≥ 2 時換說法、只在 `remindDay()` 的日子跳。

- **不寫 LeetCode 的人（build 46）**：`codeTab()` = 這個帳號有沒有在寫題，只能影響畫面，`compute()` 不能看它；新增跟解題有關的畫面都要用它包起來，也不要在共用的文字裡寫死解題、論文、貝斯、西洋棋。新的人用 `START_HABITS` / `START_REWARDS`（id 要跟 `DEFAULT_*` 一樣，或加進 `mergeCloudMeta()` 的 `own`），`DEFAULT_HABITS` 只留給舊帳號辨認，不要改內容（`freshen()` 靠它比對）。給一般人的任務（`PLAIN_Q`）只在不寫題的日子、`PLAIN.day` 之後才加入；`h.since` 是登入舊帳號時帶過去的習慣，以前的任務不能算它。徽章牆用 `badgeList()`，發徽章照舊看全部 `ACH`。
- **搜尋（build 32）**：`srOpen()` 借用 `wwShell()`（class 加 `srv`），`srEntries()` 每次從 `state.events` 現找；關鍵字和解密後的日記不能存進 localStorage 或傳出去，標示找到的字一律用 `srMark()`（裡面有 `esc()`）。新增有文字的事件類型時，確認 `eventTitle()`、`note` 或 `review` 找得到。

- **我們的時間軸（build 29）**：`viewCoupleLife()`、`coupleIndex()`、`coupleCard()` 只能讀 `party` 物件（雲端上兩個人都讀得到的），**不能讀 `state.events`**，私人日記、記帳、沒分享的影劇才不會混進來。每日一問和一起看的片要兩個人都有才放進去（RLS 之外再擋一次）。以前的資料只在 `cpDeep()` 時拉（`party.raw.deep`），只放記憶體。測試 `node sync/test/couple-life-test.mjs`。

## 寫程式的慣例
- 照現有風格：緊湊的單行函式、`$()`、模板字串產生 HTML、`data-act` 事件委派（click / submit / change 都在檔案最後）。
- **所有顯示在畫面上的文字都要經過 `esc()`**；所有外部資料（inbox、貼上、備份、雲端）都要經過 `validXxx()`。這是 build 3 資安修正的重點，不要退步。
- 介面文字用繁體中文、口語、正面（例如「犯了不歸零」）；數字用 `fmt()`，數字字型加 `class="num"`。
- 選項的寫法：只有開 / 關用 `sw(attrs, on)` 開關（讀 `t.checked`）；2～4 個短選項用 `.seg` 分段按鈕（中文字加 `zh`）；長清單才用 `<select class="in">`（已用 `base-select` 美化，不支援的瀏覽器退回原生）。
- 字體：`--ff-zh` 是 Nunito（英文）→ 昭源甜圓（中文），數字 `--ff-num` 是 Barlow Condensed。
- 「今天」頁（`viewToday()`）：新面板要包進 `slot(順序, html)`，手機一欄時照順序排；一次性的提示寫成一行的 `.note` 放進 `.notes`，不要再做整塊的 callout 把打卡格往下擠。
- 「今天」頁次要的面板用 `fold(key, 標題, 摘要, html)`（build 30）：960px 以下預設收起來，摘要要能一眼看出需不需要展開；開關過的記在 localStorage `goal.fold`，新的 key 要加進 `FOLDS`。
- 顏色用 `:root` 的 CSS 變數；手機版斷點是 720px，手機底部分頁列是 5 個（今天、生活、惡習、題單、我的），`GROUPS` 把時間軸 / 日記 / 影劇 / 記帳收進「生活」、徽章牆 / 商店 / 紀錄 / 設定收進「我的」，桌面是 11 個（1180px 以下只留文字）；切分頁一律用 `goTab(id)`；新增分頁前先想能不能收進這兩組。
- 網路（build 31）：連 Supabase 一律用 `netFetch()`（或 `sbRest()`），連不上時丟出的錯誤 `e.net` 是 true。只有伺服器明確回 400 / 401 / 403 才能登出。
- 鍵盤（build 31）：`render()` 會把焦點放回同一顆按鈕（`focusKey()` 靠 `data-*` 認，同一頁不要有兩顆屬性一樣但功能不同的按鈕）；新的全螢幕畫面要有 `role="dialog"`，並加進 `dialogBox()`。
- 次要文字用 `--chalk-dim`，不要再加 `opacity` 變淡（對比會低於 4.5）。
- 手機的狀態列、挖孔、手勢列會蓋在網頁上（build 44）：貼到螢幕邊緣的東西（`position:fixed` / `sticky`）一律用 `--st`（上）、`--sb`（下）、`--sx`（左右）、`--gx`（左右邊距）讓開，不要寫死 `top:0` 加固定 padding。新的全螢幕畫面用 `.jwv` + `.jw` + `.jwh`，並加進 `safe-area-test.mjs`。
- 動畫都要尊重 `reducedMotion()`；音效用 `chime(kind)`，震動用 `haptic(kind)`。

## 怎麼測試
- **自動檢查**：每個 PR 和推到 main 都會跑 `.github/workflows/tests.yml`（網頁、資料庫權限、原生程式三項），紅燈不要合併。本機先跑同樣的東西：`node sync/test/release-check.mjs`（版本號、私人檔案）、`bash sync/test/run-web-tests.sh`（全部網頁測試，約 4 分鐘）、`bash sync/test/run-sql-tests.sh`（全部 SQL 權限）。新的網頁測試檔名用 `*-test.mjs`、失敗時結束代碼要是 1，就會自動跑到；新的 SQL 測試要加進 `run-sql-tests.sh` 的清單。
- `python serve.py` → http://localhost:8765/（只提供網頁檔案）。用瀏覽器開，不要登入雲端同步（那是使用者的真實資料）。
- Console 裡有 `window.__goal`（`state`、`compute()`、`ingest()`、`render()`、`checkUnlocks()`、`celebrate()`、`partyApi`、`party`、`syncParty()`、`partyBoss()`、`guard`、`addEvent()`、`validEvent()`、`focusPenalty()`、`G()`）。頂層的函式（`jSeal()`、`validJkey()`、`mergeState()`…）也可以直接在 Console 呼叫。
- 測日記：在日記分頁設定一組測試密碼，寫完看 `__goal.state.events` 裡沒有明文；「日記密碼」裡的「在這台裝置上鎖起來」可以測輸入密碼和備用碼。
- 測鎖機功能：在 `addInitScript` 裡放一個假的 `window.Capacitor`（`isNativePlatform: () => true`、`nativePromise` 依方法名稱回傳假資料：`guardStatus`、`focusStart`、`drainQueue`、`healthRead`…），就能在瀏覽器裡測專注面板、緊急解鎖、Health Connect 轉換。
- 原生程式在雲端可以做編譯檢查：從 GitHub raw 下載 `Reginer/aosp-android-jar` 的 `android-36/android.jar`，Capacitor 類別寫幾個空殼，`javac -cp android.jar` 編譯 `com/wayne/goal/*.java`（Google Maven 連不到，不能跑 Gradle）。空殼要跟真的 Capacitor 一樣：`JSObject.fromJSONObject()` 會丟 checked `JSONException`，呼叫的地方都要包 try-catch（build 9 的 `guardStatus()` 漏了，空殼又沒丟例外，所以一直沒抓到）。
- 測隊伍時把 `__goal.partyApi` 的方法換成回傳假資料的函式，再呼叫 `__goal.syncParty()`。
- 測情侶一起記帳：`node sync/test/couple-money-test.mjs`（兩個帳號，約 80 秒）；權限 `bash sync/test/run-party-v6-test.sh`。
- 測記帳：`node sync/test/spend-test.mjs`（不連網路，約 15 秒）。
- 測時間軸和回憶：`node sync/test/life-test.mjs`。
- 測情侶隊的時間軸和隱私：`node sync/test/couple-life-test.mjs`（兩個帳號、假的 Supabase）。
- 測改習慣分數、刪習慣：`node sync/test/habit-score-test.mjs`。
- 測情侶的每週回顧：`node sync/test/couple-week-test.mjs`。
- 測一般人看到的內容、寫題的人不變（會跟 build 45 逐頁比）：`node sync/test/plain-test.mjs [舊版 index.html]`。
- 測簡單模式：`node sync/test/simple-test.mjs`。
- 測 10 秒日記：`node sync/test/quick-diary-test.mjs`。
- 測日記照片：`node sync/test/photo-test.mjs`（兩個帳號、假的 Storage，約 1 分鐘）；權限 `bash sync/test/run-party-v7-test.sh`。
- 測好幾天沒來、通知提示：`node sync/test/away-test.mjs`。
- 原生程式的編譯檢查和通知邏輯：`bash android-app/test/run-inbox-test.sh`（第一次會下載 jar，約 10 秒）。
- 測搜尋：`node sync/test/search-test.mjs`。
- 測任務獎勵不會回頭變少：`node sync/test/quest-test.mjs`。
- 測第一次使用的引導（新的人、舊使用者、新裝置登入）：`node sync/test/intro-test.mjs`。
- 測「今天」頁的收合：`node sync/test/today-test.mjs`。
- 測按鈕有沒有被狀態列、手勢列蓋住（直放、三顆按鍵、橫放）：`node sync/test/safe-area-test.mjs`（約 1 分鐘）。
- 測離線、弱網路、登入憑證、鍵盤：`node sync/test/offline-keyboard-test.mjs`。
- 測從舊版直接更新：`node sync/test/upgrade-test.mjs [舊版 commit]`（預設 build 25）。改到事件、`compute()`、`migrate()`、同步時一定要跑。
- 測影劇：雲端 session 連不到 TMDB（api.themoviedb.org、image.tmdb.org 都被擋），用 Playwright 的 `route` 攔 `…supabase.co/functions/v1/tmdb?path=…` 回假的搜尋結果（記得放幾筆壞資料：person、`javascript:` 海報、`<img onerror>` 片名），`image.tmdb.org` 回一張假圖。代轉函式本身用 `node sync/test/tmdb-function-test.mjs` 測。
- 改了 SQL 可以在本機測：雲端環境有 PostgreSQL 16，建一個假的 `auth` schema（`auth.users`、用 `request.jwt.claim.sub` 實作 `auth.uid()`）和 `anon` / `authenticated` 角色，再 `set role authenticated` 模擬不同使用者。
- 測多天的邏輯：改 localStorage 的 `goal.v1`（例如把 Boss 的 `createdAt` 或事件的 `ts` 往前調）後重新整理。測完 `localStorage.clear()`。
- 每個分頁都切一次，確認沒有出現「這一頁顯示不出來」，Console 沒有錯誤；舊資料（缺新欄位）要能正常載入。

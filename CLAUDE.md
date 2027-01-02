# Goal 成就板：給 Claude 的專案說明

自我鼓勵的成就系統：打卡、LeetCode 判題、XP / 等級 / 代幣 / 徽章、獎勵商店、惡習 Boss，網頁 + Android App + 桌面小工具，Supabase 雲端同步。
使用者是 Wayne（寫 LeetCode、做 LLM 研究、練貝斯、學西洋棋），介面全部是繁體中文。

**接下來要做什麼：看 `NEXT.md`。** 功能清單與進度在 `ROADMAP.md`，設計理由與數值在 `PLAN.md`，資安注意事項在 `SECURITY.md`。

## 這個 repo 和使用者電腦的關係
- `wayne935/goal`（公開）是完整專案，**main 的根目錄同時是 GitHub Pages 網站**（https://wayne935.github.io/goal/）和 Android App 自動更新的來源。
- 使用者電腦上的工作資料夾是 `G:\我的雲端硬碟\Claude\Goal`（Google 雲端硬碟），裡面另外有私人資料：`data/`（紀錄）、`inbox/`（AI 判題結果、題單）、`env.txt`。**這些永遠不能進 repo**，`.gitignore` 已排除，`release-check.mjs` 也會擋。
- 在雲端 session 改完後，使用者要把變更拉回 Goal 資料夾；結束時在回覆裡列出改了哪些檔案。

## 規則在哪裡
- **測得到的規則不寫在這裡，寫在測試裡**：動手前先看一次 `sync/test/rules-test.mjs`（每一行檢查的名稱就是一條規則），沒過時那一行會說怎麼修。這份文件只留測不到的規則和要先知道的架構。
- 新規則能用測試擋的，就加進 `rules-test.mjs`（或那個功能自己的測試），並在 `rules-prove.mjs` 加一個「故意弄壞」的例子，跑過確認真的擋得住；不要再寫進這裡。

## 發佈規則（重要）
- **推到 main = 立刻上線**：Pages 一兩分鐘內更新，手機 App 下次開啟就會下載。開發請在分支上做，測過再合併到 main。
- 版本號（`APP_BUILD`、`version.json`、`NATIVE_VERSION`）和 `ROADMAP.md` 的執行紀錄（日期 + build + 一句話）：`node sync/test/release-check.mjs` 會說哪裡沒改到。`ROADMAP.md` 的狀態也要更新。`android-app/www/` 是建置時才複製的，不用手動同步。
- 只改網頁時不用重新建置 App。改了 `android-app/` 的原生程式（Java、小工具 XML）時，要告訴使用者執行 `build-android.bat` 重新建置、重新安裝。`version.json` 的 `minNative` 是「網頁最低要哪一版原生程式」：新網頁在舊 App 上還能用就不要改，改了的話還沒重新安裝的手機會收不到更新。
- 改了使用者看得到或用得到的東西，要由沒寫這段程式的 agent 實際操作過、附截圖才算完成：照 `.claude/skills/verify-goal/SKILL.md` 做。新的按鈕、表單、選項要寫進 `verify/features.md`（`node sync/test/verify-list-test.mjs` 會檢查）。

## 架構（全部在單一 `index.html`）
- **Event sourcing**：`state.events` 是唯一的真相，XP、代幣、徽章進度、Boss 血量、任務和目標的獎勵全部由 `compute()` 推算；刪除事件後數字會自動回推。新功能也要這樣做，不要另外存計算結果。
- **事件類型**：每一種的例子和誰會產生，在 `rules-test.mjs` 的 `EV`；欄位和格式看 `validEvent()`。生活類的新類型還要加進 `lifeIndex()` 和 `dayCard()`；有文字的要確認搜尋（`eventTitle()`、`note` 或 `review`）找得到。原生端產生的由 `drainWidgetQueue()` 直接用 `validEvent()` 收。
- **設定類資料**放在 `goal_meta` 同步（`metaPayload()`），每一種都有一個 `validXxx()` 檢查函式；舊版 App 推上來的可能缺欄位。
- 主要常數在檔案開頭：`DEFAULT_HABITS`、`DIFF`、`QUEST_POOL`、`WEEK_GOALS`、`BOSS`、`ACH`（徽章，`v: s => ...` 從 `compute()` 的結果取值，`legend: true` 是傳說級）。
- **會影響以前獎勵的設定都要記日期**：`settings.codeDays`（任務包不包含解題，用 `codeOn(day)` / `codeWeek(wk)` 判斷、`setCode()` 修改）、`goneHabits`（刪掉的習慣，`hadHabit()`）、`habitWas`（以前的分數，`habitAt()`）、`h.since`（登入舊帳號時帶過去的習慣）。不這樣做，以前拿到的獎勵和寶箱會變。只要習慣的名稱、圖示時用 `habitAny(id)`（刪掉的也找得到）。
- **慶祝動畫**：`celebrations` 佇列 + `showNextCelebration()`。每台裝置看過了沒記在 localStorage（`goal.levelSeen`、`goal.bossSeen`…），第一次看到的東西只記錄不播放；跨裝置的在 `state.seen`：播之前看 `seenN(key)`、播完 `markSeen(key, n)`。`checkUnlocks()` 在 `levelReady`（開機同步完）之前不做事。
- **啟動流程**：`#splash` 蓋著時跑 `bootLocal()`（只放本機就有、很快的東西），畫一次完整畫面後 `reveal()`。`booting` 時慶祝動畫先排隊。背景更新用 `render(QUIET)`（HTML 沒變就不重畫），使用者操作後用 `render()`。
- **Android 橋接**：`IS_NATIVE`、`nat(method, opts)` 呼叫 `GoalWidgetPlugin.java`；小工具資料由 `pushWidget()` 送出，小工具的打卡由 `drainWidgetQueue()` 收回。
- **鎖手機**：原生端 `GuardState.java` 是規則的來源（專注、宵禁、分心 App 放行、守護服務開著的時段），事件走 GoalStore 佇列並直接上傳雲端；網頁用 `pushGuard()` 送設定（`validGuard()`）、`refreshGuard()` 讀狀態（`guard` 物件，不進 `state`）。習慣的 `log`（`manual` / `focus` / `both`）用 `logMode(h)` 判斷。懲罰算法 `focusPenalty()`。
- **通知**：`Inbox.java` 每 20 分鐘（`setAndAllowWhileIdle`，半夜 0～8 點不檢查）用自己的登入讀雲端，看到哪裡記在 `goal_inbox` 的 `at_<帳號 id>`（雲端時間字串直接比大小）；網頁用 `inboxSeen()` 告訴它看到哪裡，新增會通知的東西時兩邊都要改。留言以外不顯示內容。`GuardState.notifyReminder()` 在 `awayDays()` ≥ 2 時換說法、只在 `remindDay()` 的日子跳。
- **雲端同步**：Supabase（`SB` 常數，publishable key 本來就公開，靠 RLS 保護），資料表見 `sync/supabase-setup.sql`。`runSync()` 先把事件和設定全部拿到，再一次併進當下的 `state`；先推設定再推事件；設定用 `canon()` 跟雲端比，不一樣就推。換 build、隔 24 小時、按「立即同步」會整份重新核對（所以新增事件類型一定要加 `APP_BUILD`）。手機原生端自己上傳的紀錄（`NATIVE_SRC`）可能比刪除還晚到。
- **本機紀錄屬於某一個帳號**（`state.owner`）：換帳號登入時 `bindAccount()` 把目前的 `state` 收進 `goal.v1@<帳號 id>`。新增任何同步、上傳、讀寫資料夾的路徑，都要先確認是同一個帳號。

## 各功能要知道的事
- **日記**：標題和內文用日記密碼加密（`jSeal()` / `jDecrypt()`），網頁其他地方只能用明文的 `day` / `words` / `mood` / `tags`，不要把內文放進事件的其他欄位。金鑰 `state.jkey` 合併用 `pickJkey()`（不看 `metaAt`）；這台裝置的金鑰在 IndexedDB。寫日記畫面 `.jwv` 放在 `#view` 外面，`render()` 不會打斷輸入。`quick: 1` = 只點心情的 10 秒日記：算篇數、回憶時要排除。
- **日記照片**：事件只存編號（`photosOk()`、`photosOf()`），照片在 Supabase Storage `goal-photos`（沒執行 SQL 時 `photosOn()` 是 false）。`<id>/d/` 是用日記金鑰加密的，`<id>/s/` 是分享用的明文。畫面用 `phRow()` 產生、`fillPhotos()` 補圖，不要把 `blob:` 網址寫進 HTML 字串。編輯日記的程式要保留或明確換掉 `photos`。
- **隊伍**：資料表在 `sync/party-setup.sql`，之後的 `party-v2.sql`（聊天、送禮、戳一下、見證人）、`v3`（一起專注）、`v4`（情侶隊）、`v5`（一起看的片）、`v6`（情侶記帳）、`v7`（照片）；沒執行時 `party.v2`～`party.v6` 是 false、功能要自動隱藏。雲端 session 不能動資料庫，SQL 要使用者自己到 SQL Editor 執行。API 都包在 `partyApi`；別人的資料放在記憶體的 `party` 物件，一律經過 `validParty*()` 這類檢查。共同 Boss 由 `partyBoss()` 在前端推算。
- **情侶隊**：`isCouple()`、`partner()`、`partyCap()`。交換日記 = 按「分享」時把那一篇的**明文**複製到 `goal_exchange`（`cpShare()` / `cpUnshare()`），自己的日記事件不改、仍然加密；分享狀態只看雲端（`party.shared`）。每日一問的題目 `QUESTIONS[qOf(day)]`，答案記 `qid`，題目只能往後加。每日一問和一起看的片，兩個人都有才看得到對方的（RLS 擋，前端再擋一次）。玫瑰外觀用 `ownsTheme()` 判斷。以前的資料只在 `cpDeep()` 時拉。
- **每週回顧**的語氣是一起回顧：數字一律兩個人合計，不提誰沒寫、誰心情不好。
- **情侶一起記帳**：`expense` 的 `split`（`splitOk()`），`amount` 是自己分攤的那一份、可以是 0，所以判斷「沒花錢」一律看有沒有 `cat`。由 `moneyPush()` 複製到 `goal_shared_expenses`；傳過哪些記在 localStorage `goal.moneySent@<帳號>`，只有 `state.deleted` 裡有的才能當成刪掉。餘額只用雲端的 `goal_shared_balance()`，不另外存。
- **記帳**：金額和備註不能放進可以分享的回顧圖。每月預算是 `settings.budget`，進度在 `budgetInfo()`。
- **影劇**：TMDB 經過使用者 Supabase 的 Edge Function `tmdb`（`sync/tmdb-function.ts`，secret `TMDB_KEY`，關掉 Verify JWT、函式自己檢查登入，只放行搜尋和電影 / 影集資料的路徑）。海報只收 `posterOk()` 的路徑。獎勵給「寫心得」，每部電影 / 每一季（`watchKey()`）一次。
- **不寫 LeetCode 的人**：畫面用 `codeTab()` 判斷，新增跟解題有關的畫面都要用它包起來，共用的文字裡不要寫死解題、論文、貝斯、西洋棋。徽章牆用 `badgeList()`，發徽章照舊看全部 `ACH`。
- **簡單模式**：一律用 `isSimple()` 判斷。會扣代幣或會過期的東西（進行中的契約、沒開的寶箱）收起來時也一定要看得到。
- **第一次使用的引導**：`introStep()` 只看紀錄和設定是不是全新的，登入的人要等第一次完整同步（`state.sync.fullAt`）才判斷；不能用 `metaAt` 判斷。
- **好幾天沒來**（`welcomeNote()`）的語氣不提「斷了」「漏了幾天」，出現時不要再放別的催促提示。

## 寫程式的慣例
- 照現有風格：緊湊的單行函式、`$()`、模板字串產生 HTML、`data-act` 事件委派（click / submit / change 都在檔案最後）。
- **顯示在畫面上的文字都要經過 `esc()`，外部資料（inbox、貼上、備份、雲端）都要經過 `validXxx()`**。`rules-test.mjs` 會在每一頁塞怪字，但測不到按了才出現的畫面和提示（`toast()`），那些要自己看。
- 介面文字用繁體中文、口語、正面（例如「犯了不歸零」）；數字用 `fmt()`，數字字型加 `class="num"`。字體是 `--ff-zh`、`--ff-num`，顏色用 `:root` 的 CSS 變數。
- 選項：2～4 個短選項用 `.seg` 分段按鈕（中文字加 `zh`），長清單才用下拉選單。
- 「今天」頁（`viewToday()`）：新面板要包進 `slot(順序, html)`，手機一欄時照順序排；次要的用 `fold(key, 標題, 摘要, html)`，摘要要能一眼看出需不需要展開；一次性的提示寫成一行的 `.note` 放進 `.notes`，不要把打卡格往下擠。
- 新增分頁前先想能不能收進 `GROUPS` 的「生活」或「我的」（手機底部只放 5 個）。手機版斷點是 720px，1180px 以下分頁只留文字。
- 新的全螢幕畫面用 `.jwv` + `.jw` + `.jwh`，並加進 `safe-area-test.mjs`。
- `render()` 會把焦點放回同一顆按鈕（`focusKey()` 靠 `data-*` 認），同一頁不要有兩顆屬性一樣但功能不同的按鈕。

## 怎麼測試
- **自動檢查**：每個 PR 和推到 main 都會跑 `.github/workflows/tests.yml`（網頁、資料庫權限、原生程式三項），紅燈不要合併。本機跑同樣的東西：`node sync/test/release-check.mjs`（版本號、執行紀錄、私人檔案）、`bash sync/test/run-web-tests.sh`（全部網頁測試，約 4 分鐘）、`bash sync/test/run-sql-tests.sh`（全部 SQL 權限）、`bash android-app/test/run-inbox-test.sh`（原生程式的編譯檢查和通知邏輯；雲端不能跑 Gradle）。
- 改到一半先跑 `node sync/test/rules-test.mjs`（約 5 秒）和那個功能自己的 `sync/test/*-test.mjs`（第一行寫它測什麼、怎麼跑）。新的網頁測試檔名用 `*-test.mjs`、失敗時結束代碼要是 1，就會自動跑到。
- 手動看：`python serve.py` → http://localhost:8765/（只提供網頁檔案）。不要登入雲端同步（那是使用者的真實資料）。測完 `localStorage.clear()`。
- Console 裡有 `window.__goal`（`state`、`compute()`、`addEvent()`、`partyApi`、`party`、`guard`、`celebrate()`…），頂層的函式也可以直接呼叫。測隊伍時把 `partyApi` 的方法換成回傳假資料的函式，再呼叫 `syncParty()`；測多天的邏輯就把 `goal.v1` 裡的 `ts`、`createdAt` 往前調再重新整理。
- 測鎖機功能：在 `addInitScript` 裡放一個假的 `window.Capacitor`（`isNativePlatform: () => true`、`nativePromise` 依方法名稱回傳假資料：`guardStatus`、`focusStart`、`drainQueue`、`healthRead`…）。
- 雲端 session 連不到 TMDB：用 Playwright 的 `route` 攔 `…supabase.co/functions/v1/tmdb?path=…` 回假的搜尋結果（記得放幾筆壞資料），`image.tmdb.org` 回一張假圖。

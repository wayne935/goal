# 接下來要實作的事

> 更新：2027-01-02　｜　目前網頁 build 47，原生 NATIVE_VERSION 7（`version.json` 的 minNative 刻意維持 6，見下面 NATIVE_VERSION 7 那一條）
> 先讀 `CLAUDE.md`（架構、發佈規則、測試方法）。設計理由與研究依據在 `PLAN.md` 第 8 節。

## 目前狀態
- 階段 1～3 完成：打卡、LeetCode 判題、徽章、商店、題單、每日任務、每週回顧、PWA、Supabase 同步、Android App 與小工具。
- **8.1 惡習 Boss 完成（build 5，2026-10-23）**：「惡習」分頁、`restraint` / `relapse` 事件、`simulateBosses()` 逐日推算血量、打倒動畫、存錢罐、6 個徽章。數值在 `BOSS` 常數。
  - 已知取捨：建立 Boss 的當天就算第一個攻擊日；手機底部分頁列已有 7 個分頁。
- **8.2 承諾契約完成（build 6，2026-10-25）**：`contract_open` 事件與 `settleContracts()`、「今天」頁開局畫面（週一 / 每月 1 號 / 生日）、連續天數保護卡（`freeze_buy` + `planFreezes()`）、綁定獎勵（`state.bundles`）、4 個徽章。數值在 `CONTRACT`、`FREEZE` 常數，細節見 PLAN 8.2。
  - 使用者的決定：倍率依難度 1.5 / 2 倍（比最近 4 週平均難 = 2 倍）、簽約 1 小時內可取消、每週最多 2 份、保護卡 150 代幣最多 2 張、要做生日開局。
  - 已知取捨：連續空白的天數比手上的保護卡多時整段不補（卡退回、不浪費）；凌晨 `dayStartHour` 前簽的約算前一天那週；契約達成只跳 toast，沒有全螢幕動畫。
- 使用者還沒做的事：重新建置一次 App（讓原生震動與資安修正生效）、在設定填生日、正常使用一週後回報數值手感。
- **8.3 隊友副本完成（build 7，2026-10-25）**：`sync/party-setup.sql`（4 張表、3 個函式、RLS，已在本機 PostgreSQL 模擬 Supabase 實測，`sync/test/run-party-test.sh` 可重跑）、`partyApi` / `party` / `syncParty()` / `partyBoss()`、「今天」頁隊伍面板、設定頁隊伍管理與分享程度、改密碼、`cheer` / `party_reward` 事件、5 個徽章。數值在 `PARTY` 常數，細節見 PLAN 8.3。
  - 使用者的決定：朋友帳號由使用者在 Supabase 後台建、網頁可改密碼；預設只分享「有沒有紀錄 + 分類」；共同 Boss 每人 150 血、打倒每人 +40 XP / +60 代幣；收到加油 +5 代幣、每天最多 3 次計分。
  - 已知取捨：共同 Boss 的獎勵週日結束後才入帳（只檢查上一週，超過兩週沒開網頁會漏掉）；每台裝置用自己本機的紀錄算自己的傷害、用雲端摘要算隊友的，同步前後數字可能差一點；隊友可以竄改自己的摘要（只影響隊內公平）；這次沒做「隊友當契約見證人」和小工具顯示隊伍。
  - SQL 已執行、build 7 已上線。使用者還要做端對端測試（測試帳號 + 兩個瀏覽器，組隊、打卡、加油）。
- **build 8 修正（2026-10-25）**：同一個瀏覽器換帳號登入會把上一個帳號的本機紀錄同步過去。現在本機紀錄綁定帳號（`state.owner`、`bindAccount()`），細節見 `SECURITY.md`。被複製過資料的測試帳號要在 Supabase 刪掉重建。

- **build 9 鎖機專注與自動紀錄（2026-11-02，PLAN 第 9 節）**：原生 `GuardService` / `LockActivity` / `GuardState` / `GuardReceiver` / `HealthBridge`，網頁的 `focusPanel()`、`reviewPanel()`、`guardSettingsHTML()`、`syncHealth()`、`focus` / `gate` 事件。網頁在瀏覽器實測（含模擬 Android 橋接）；原生程式在雲端用 android-36.jar 編譯檢查過，**還沒在實機跑過**。
  - 使用者的決定：專注用白名單；緊急解鎖 = 沒收獎勵 + 扣代幣（每週加倍）+ 連勝歸零；社群 / 手遊參考 ClaryMind；學習類任務只能鎖機記錄，喝水這類用按的，分類由使用者在前端設定。
  - 已知取捨：守護服務是無障礙服務，App 被強制停止時鎖不住（所以專注 / 宵禁期間關掉服務 = 視同緊急解鎖）；Health Connect 只在打開 App 時讀；宵禁守住的獎勵在宵禁結束時（或下次打開 App）才入帳；分心 App 放行對全部分心 App 一起生效（跟 ClaryMind 一樣）。
  - 使用者還要做：重新建置 App、開權限、實際用一週回報（特別是鎖定畫面在 Pixel 9a / Android 17 上的行為）。
- **build 10 手機介面修正（2026-11-04）**：習慣設定卡片排版（980px 以下）、專注面板統計列間距、Health Connect 自動記錄的慶祝畫面（`celebrations` 新類型 `health`，`playHealth()`；`syncHealth()` 用 `compute()` 前後差算總獎勵、`S.per[id]` 算每筆）與 `healthSummary()`。
- **build 11 字體與選單美化（2026-11-04）**：`--ff-zh` 改成 Nunito → 昭源甜圓（英文字型排第一，中文自動落到甜圓）；`select.in` 在 `@supports (appearance:base-select)` 裡換樣式；開 / 關用 `sw(attrs, on)` 產生的開關（change 用 `t.checked`，`setGuardField()` 也認 checkbox）；Boss 難度用 `.seg.zh`。
- **build 12「今天」頁整理（2026-11-04）**：`viewToday()` 上方是 `.notes`（一行一條的提示：`reviewPanel()` 沒打開時、`contractNudge()`、連結資料夾），再來是「現在要處理」的東西（打開的回顧、進行中的專注、開局表單），下面是 `.tgrid` 兩欄；每個面板包在 `slot(順序, html)` 裡，960px 以下兩欄變成一欄、照 `--o` 排序。`contractInfo()` 給契約面板和提示共用。網頁版 `focusPanel()` 是可以展開的 `details.fmini`。手機頁首在 720px 以下是固定在上方的一行。
- **build 13（2026-11-05）**：手機底部 5 個分頁，`ME_TABS`（徽章牆、紀錄、設定）收進「我的」（`.tab-me`，720px 以下才出現；子分頁 `.subtabs` 在 `render()` 加在頁面最上面；上次看的記在 localStorage `goal.meTab`）。徽章牆每個分類是 `details.bcat`，展開的分類記在 `goal.badgeOpen`。遊戲設計候選：各領域等級（用現有 `catXp`）、每日寶箱（內容用 `hashStr(事件 id)` 決定）、外觀收藏、4～6 週賽季、斷掉後的回歸獎勵、LeetCode 間隔複習、每月回顧卡。
- **build 14（2026-11-05）**：各領域等級：`compute()` 多一個 `S.skills`（`skillKey()`：興趣類每個習慣一條 `h:<id>`，其他照分類；只算事件本身的 XP，加成不算），`skillLevel()` 曲線是 40 + 20×L，稱號在 `SKILL_TITLES`（每 3 級換一個），`skillsPanel()` 放在徽章牆最上面，升級提示在 `checkMilestones()`（這台裝置第一次看到的只記在 `goal.skillSeen`）。間隔複習：`reviewQueue()` 從 leetcode 事件推算（`REVIEW_GAPS` = 3/7/21/60 天，通過滿 5 天就不再提醒），`reviewQueuePanel()` 在題單頁最上面，「今天」頁記錄解題的說明會顯示到期題數。
- **build 15（2026-11-05）**：`CHEST`、`COMEBACK`、`COSMETICS` 常數。寶箱 = `chest_open` 事件（`day` 是任務完成那天），`compute()` 在每日任務之後用 `chestRoll(day, owned)` 推算內容（`hashStr`），結果在 `S.chests`；外觀 = `cosmetic_buy` 事件，擁有的在 `S.owned`，套用哪一個是 `settings.theme`（`validSettings()` 只收目錄裡的 id），`applyTheme()` 換 `--felt` 系列變數。回歸加成 `comebackInfo()`：每天事件本身的 XP 記在 `d.evXp`，加成記在 `d.comebackXp`；「今天」頁有提示。
- **build 16（2026-11-05）**：賽季 `SEASON`（`anchor` 2026-11-02、28 天、30 階 × 80 XP、`rewards` 只給代幣），`compute()` 在回歸加成之後照日期累積 `d.xp` 算 `S.seasons[n]`（`tier`、`doneDay`），`seasonPanel()` 在「今天」頁（slot 4）。每月回顧 `monthRecap()` / `recapPanel()`（紀錄頁最上面）/ `recapImage()`（canvas 畫圖，先用 `document.fonts.load()` 載入要用的字）。新徽章 `ss_1`、`ss_3`、`ss_13`、`ch_10`、`ch_legend`。
- **build 17（2026-11-05）**：季節 Boss `SBOSS`（600 血、`roster` 5 隻輪流、各有弱點分類），`compute()` 在賽季通行證之前用 `sbossDayDmg()` 逐日算傷害（只看 `d.catXp` 和 `d.questDone`，所以獎勵的 XP 不會反過來打 Boss），結果在 `S.sboss[n]`；`sbossHTML()` 在賽季面板裡；打倒動畫是 `celebrations` 的 `sboss` 類型（`goal.sbossSeen`）；徽章 `sb_1`、`sb_5`。
- **build 18 / NATIVE_VERSION 5（2026-11-05）**：晚上提醒（`GuardState.notifyReminder()`）照 summary 的 `streak`、`active`、`freezes`、`comeback` 換文字；`pushWidget()` 送這些欄位。原生端 `GoalStore.currentSummary()` 換日時自己推算（前一天有紀錄就延續、剛好昨天沒紀錄而有保護卡就用一張、否則歸零並在連續 3 天以上時標記回歸加成），小工具打卡和原生的專注完成 / 宵禁守住會 `markActive()`（今天第一次 +1）。網頁打開時會送正確的數字蓋過去。原生程式已在雲端用 android-36.jar 編譯過，**還沒在實機跑過**。
  - 2026-11-05 使用者已拉回檔案並重新建置 App（NATIVE_VERSION 5，含 build 9 的鎖機專注、Health Connect）。接下來等實機回報：晚上提醒文字、鎖定畫面、通知在 Pixel 9a / Android 17 上的行為。
  - 實機回報 1（2026-11-05）：25 分鐘專注到時有自動入帳、專注鎖會解開；之後打開分心 App 出現「上鎖中、深呼吸」是分心 App 放行（整天都鎖，照設計）。問過使用者要不要改成「專注完送免費放行」或只在專注時鎖，使用者選**不用改**。
- **NATIVE_VERSION 6（2026-11-09，網頁仍是 build 18）**：實機回報 2：放行設 3 分鐘，①選完時間有時沒回到原本的 App ②到期沒鎖回。原因：①`LockActivity.finish()` 後回哪個任務由系統決定（從服務開的新任務有時被標成回主畫面）②`GuardService` 每 15 秒補查用的 `lastPkg` 會被輸入法、systemui、對話框事件蓋掉，而且一直滑同一個 App 不會有新事件。修法：`LockActivity.backToApp()` 用 launch intent 叫回原 App；`GuardService` 的 `fgPkg` 只在真正的 Activity（`getActivityInfo` 查得到，或主畫面、看不到的系統 App）時更新；`scheduleNext()` 排到放行到期 / 專注結束的那一刻（`GuardService.poke()` 在 `openGate()`、`start()` 時呼叫），螢幕打開也檢查；`LockActivity.shown` + 1.5 秒驗證，鎖定畫面沒出現就 `GLOBAL_ACTION_HOME` 並發通知。雲端編譯過，**還沒實機測**。使用者要重新建置 App。
  - 還沒做：回顧卡在 App 裡只能截圖（WebView 不能長按存圖）。
  - 數值都是草案（賽季每階 80 XP、各階代幣、寶箱機率），等使用者用一兩週回報手感再調。

- **build 19 隊伍擴充（2026-11-25，PLAN 8.4）**：`PARTY` 多了 `weakDmg`、`heal`、`v2`、`cheerQuest`、`quest`，`pull` 改成 59；`PARTY_BOSSES` 第三欄是弱點；`PARTY_QUESTS` / `pqTier()`；`partyBoss()` 改寫（`joinedBy()`、`memberCats()`、`miss`、`healed`、`fullDays`），`partyQuestState()`、`partyStreak()`（`S.pstreak`）、`grantPartyQuest()`（新事件 `party_quest`）；額外任務 `d.cheersOut` → `d.cheerQuest`，`cheerQuestLine()` 在今日任務面板；週報 `partyRep`、`partyReportHTML()`、`partyReportImage()`。3 個徽章 `p_streak7`、`p_streak30`、`p_quest5`。在瀏覽器用假的 Supabase 回應（4 人隊伍、中途加入、漏打、髒資料）測過，數字都對過。
  - 研究後剩下的隊伍功能（中等 / 困難，要改 SQL 或原生）：加油選表情、戳一下、隊友當契約見證人、送禮物、自訂挑戰、聊天、照片打卡、推播、小工具顯示隊伍、一起鎖機、職業系統。

- **build 20 隊伍第二輪（2026-11-25，PLAN 8.5）**：`sync/party-v2.sql`（`goal_cheers.kind`、`goal_nudges`、`goal_gifts`、`goal_witness` + `goal_witness_verdict()`、`goal_party_messages`），權限測試 `sync/test/run-party-v2-test.sh`。網頁：`CHEER_KINDS`、`GIFTS`、`CHAT`、`CONTRACT.witnessBonus`；`partyApi` 新方法；`validNudge/Gift/Witness/Message()`；`party.v2` 決定要不要顯示；`partyUI`（選單、聊天狀態）；`sendNudge()`、`sendGift()`、`sendVerdict()`、`syncWitness()`、`ingestGifts()`、`ingestVerdicts()`、`noticeNudges()`、聊天 `toggleChat()` / `pollChat()` / `postChat()`（只更新 `#pchatlist`，不重畫整頁；`render()` 會保留聊天輸入框的焦點）。瀏覽器測過有 SQL 和沒 SQL 兩種情況。
  - 🙋 使用者要做：在 Supabase SQL Editor 執行 `sync/party-v2.sql`。

- **build 21 一起專注（2026-11-25，PLAN 8.6）**：`sync/party-v3.sql`（`goal_focus_rooms`、`goal_focus_members`、3 個函式），權限測試 `sync/test/run-party-v3-test.sh`。網頁：`GROUP` 常數、`partyApi.rooms/roomMembers/roomOpen/roomStart/roomCancel/roomJoin/roomLeave/roomState`、`validRoom()` / `validRoomMember()`、`party.v3`、`currentRoom()`、`roomResult()`、`groupTick()`（開始鎖機、對照 `focus` 事件回報、結算）、`groupPollSet()`（4 秒輪詢）、`groupHTML()`、新事件 `group_focus`、徽章 `gf_1`、`gf_10`。在瀏覽器用假的 `window.Capacitor`（`focusStart`、`guardStatus`、`drainQueue`）和假雲端測過：全員撐完、有人解鎖、沒執行 SQL、筆電網頁。
  - 🙋 使用者要做：執行 `sync/party-v3.sql`；找一位隊友實機試一次（兩支手機、Goal 都開著、按開始），回報鎖定畫面、狀態更新、結算的感覺。

## 1. 之後的候選（依建議順序）
1. **實機回饋修正**：build 9 的鎖定畫面、通知、Health Connect 第一次在 Pixel 9a 上跑，先處理使用者回報的問題。
2. **小工具加「忍住了」按鈕、顯示專注倒數**：原生改動（`GoalWidgetProvider.java`、`goal_widget.xml`、`GoalStore` 佇列支援 `restraint` 事件），要 bump `NATIVE_VERSION`、`minNative`，請使用者重新建置。
3. **惡習 Boss 接上分心 App 放行紀錄**（`gate` 事件）：放行太多自動算犯了；宵禁取代原本「自動判定半夜滑手機」的構想。
3b. **筆電也一起鎖**：Chrome 擴充功能在專注期間擋分心網站。
4. **LeetCode Chrome 擴充功能**（階段 4，可選）：偵測 Accepted，送出 `leetcode_submitted: true` 的事件。
5. **數值調整**：等使用者回報一週的使用手感，不要自己猜（契約倍率、保護卡價格也一樣）。

- **build 22 日記（2026-11-25，PLAN 11）**：設計文件（Claude Doc）https://claude.ai/artifact/9jvb6X4exJg6T1ndg7biK8 。`journal` 事件、`JOURNAL` / `MOODS` / `JTAGS` 常數、加密在 `jSeal()` / `jDecrypt()`（事件 id 當 AES-GCM 附加資料），金鑰 `state.jkey`（`validJkey()`、兩台裝置衝突用 `pickJkey()`：同一把取 `at` 比較新的，不同把留 `created` 比較早的），這台裝置的金鑰在 IndexedDB `goal-journal`（`<帳號 id>:<kid>`）。寫日記畫面 `.jwv` 放在 `#view` 外面（重新整理畫面不會打斷輸入）。`QUEST_POOL` 的任務可以有 `since`，`q_journal` 從 `JOURNAL.since`（2026-11-27）才加入，舊日子的任務不變。
  - 使用者的決定：先做日記、要跟 XP / 代幣掛勾、用日記密碼加密（不然 Supabase 後台看得到對方的日記）、情侶隊是重點（兩人每天開、都用 Pixel、對方已有帳號）、目前沒有朋友隊所以維持一人一隊、要做每日一問、心情預設給對方看。不串 Pixel Journal。
  - 已知取捨：搜尋只能用標籤和日期（內文是加密的）；兩台裝置在同步前各自設定了不同的日記密碼時，後設定的那台寫的日記只能在那台打開；草稿沒有加密（只在這台裝置）。

- **build 23 情侶隊與交換日記（2026-11-25，PLAN 11.2）**：`sync/party-v4.sql`（`goal_parties.kind` / `since`、`goal_party_days.mood`、`goal_exchange`、`goal_exchange_replies`、`goal_daily_answers`、`goal_create_party_kind()`、`goal_set_party_kind()`、`goal_set_party_since()`、`goal_answered()`、新版 `goal_join_party()`（情侶隊 2 人）、離開隊伍時收回自己分享的東西的 trigger），權限測試 `sync/test/run-party-v4-test.sh`。網頁：`COUPLE`、`COUPLE_ACTS`、`QUESTIONS` / `qOf()`；`partyApi.kind/createKind/setKind/setSince/pullExchange/myShared/share/unshare/pullReplies/reply/delReply/pullAnswers/answer/clearMood`；`party.v4` / `kind` / `since` / `exchange` / `replies` / `answers` / `shared`；`couplePanel()`（「今天」頁 slot 2：在一起第幾天、兩人今天的心情、每日一問）、`coupleNotes()`、`coupleSettingsHTML()`、日記分頁的「我的日記 | 交換日記」（`jf.view`、`viewExchange()`）、寫日記畫面的「分享給對方」開關；新事件 `couple`、5 個徽章、玫瑰外觀（情侶隊限定）。在瀏覽器用假的 Supabase 測過：分享 / 收回 / 編輯後更新 / 刪掉日記會收回、表情與文字回覆、每日一問兩人都答才看得到、紀念日與 100 天提示、心情開關、朋友隊 ↔ 情侶隊、沒執行 SQL、手機版、`<script>` 名字和內容。
  - 🙋 使用者要做：在 Supabase SQL Editor 執行 `sync/party-v4.sql`；兩個人其中一個建立情侶隊（或在設定把現有的隊伍改成情侶隊），另一個用邀請碼加入，設定在一起的日子。
  - 已知取捨：分享出去的那一份是明文（Supabase 後台看得到，跟隊伍聊天一樣），自己原本的日記還是加密的；改日記時要在寫日記畫面保持「分享」打開才會更新對方看到的內容；對方先回答每日一問時看不到「對方已經答了」（RLS 連有沒有答都擋住）；每日一問只顯示今天和昨天；交換日記一次拉最新 60 篇。
  - 2026-11-25 使用者已拉回 build 23、執行 `sync/party-v4.sql`。

- **build 24 影劇心得（2026-11-25，PLAN 11.3）**：「我的 → 影劇」（`viewWatch()`），新事件 `watch`、`WATCH` 常數、5 個徽章（`w_first`、`w_10`、`w_rev30`、`w_100` 傳說、`w_with10`）、「影劇」能力、每月回顧多一行。TMDB 走使用者 Supabase 的 Edge Function `tmdb`（`sync/tmdb-function.ts`，`node sync/test/tmdb-function-test.mjs` 16 項），網頁只拿得到登入後代轉的結果。情侶隊多了「一起看的片」（兩個人都寫完同一部 / 同一季才揭曉）和「想一起看」共用片單：`sync/party-v5.sql`（`goal_watch_together`、`goal_watchlist`、`goal_watched()`、`goal_watch_titles()`、離開隊伍的 trigger），權限測試 `sync/test/run-party-v5-test.sh`（65 項）。在瀏覽器用假的 Supabase 和假的 TMDB 測 80 項（搜尋、半顆星、季數、手動輸入、獎勵上限、編輯、刪除、揭曉、片單、函式沒建 / 沒金鑰 / 沒登入、v5 沒執行、手機 360px）。
  - 使用者的決定：TMDB 金鑰放在 Supabase 代轉（不放網頁）。設計草案沒有異議：寫心得才給分（滿 30 字 +10 XP / +6 代幣，每部電影、每一季一次，一天最多 3 部），只打分數不給分、不算連續天數；記完可以順便兌換「看一部電影」/「看一集劇」；心得是明文。
  - 🙋 使用者要做：①到 TMDB 申請 API（https://www.themoviedb.org/settings/api）②Supabase → Edge Functions 建 `tmdb` 函式（貼 `sync/tmdb-function.ts`）、關掉 Verify JWT、Secrets 加 `TMDB_KEY` ③SQL Editor 執行 `sync/party-v5.sql`。沒建函式時搜尋會顯示設定說明，仍然可以手動輸入片名。
  - 已知取捨：TMDB 的資料（片名、海報）只在搜尋和記錄當下抓一次，存在事件裡，之後 TMDB 改了不會更新；影集只到「季」，同一季每一集分開記也只有第一篇給分；一起看的片一次拉最新 100 筆，片單最多 100 部；只打分數的「一起看」也會揭曉（因為對方可能也只打分數）。
  - **下一步：記帳**（PLAN 11 的最後一步），或先處理使用者用影劇的回饋。

- **build 25 啟動更順（2026-12-25）**：流程見 `CLAUDE.md` 的「啟動流程」。`styles.xml` 加了 `windowSplashScreenBackground`（Android 12 以上系統開場畫面的底色），沒有改 `NATIVE_VERSION`，下次重新建置 App 才會生效，**還沒實機看過**。

- **build 26 多裝置同步修正（2026-12-28）**：使用者回報手機和電腦代幣不同、升級畫面在另一台又跳一次。規則見 `CLAUDE.md` 的「雲端同步」，測試 `node sync/test/sync-two-devices-test.mjs`（兩個瀏覽器 + 假的 Supabase）。
  - 找到的原因（都在測試裡重現過）：舊版不認識的事件被略過後，更新了也不會再抓；設定的 `metaAt` 一樣但內容不同時兩邊都不動；雲端設定被另一台蓋掉後不會補推；同步等網路時的打卡和刪除會被蓋掉；升級 / Boss「看過了沒」只記在各自的裝置。
  - 整份核對照 id 翻頁、翻到空頁為止（`order=id.asc`）：照時間翻頁會在別台寫入時漏掉幾筆，漏掉的會被當成雲端沒有而重推，把刪除的紀錄推回來。
  - 已知取捨：設定還是整份比新舊，兩台同時離線改不同的設定時，後改的那台會贏；同一個等級只慶祝一次（刪掉紀錄再升回來不會重播）。

- **build 27 記帳與「記生活」入口（2026-12-29，PLAN 11.4）**：`expense` 事件、`EXPENSE` / `ECATS`、`lifePanel()`（取代原本的 `journalPanel()`）、`viewSpend()`、`settings.budget`。測試 `node sync/test/spend-test.mjs`。
  - 已知取捨：只記支出、不記收入；分類固定 11 個；每日任務沒有加「記帳」（加進 `QUEST_POOL` 要給還沒到的 `since`，等上線日期確定再加）；build 26 以前的 App 看不懂 `expense`，更新後會自己補回來。
  - **下一步**：PLAN 第 12 節的改進清單。

- **build 28 生活時間軸（2026-12-29，PLAN 11.5）**：`GROUPS` / `goTab()`、`viewLife()`、`lifeIndex()`、`memories()`、`dayCard()`。測試 `node sync/test/life-test.mjs`；記帳的兩台裝置測試加在 `sync/test/sync-two-devices-test.mjs`。
  - 已知取捨：回憶不含只有打卡或花費的日子；日記分頁自己的「一年前的今天」還留著。

- **build 29 我們的時間軸（2026-12-29，PLAN 11.6）**：`tl.view`、`viewCoupleLife()`、`coupleIndex()`、`coupleDates()`、`cpDeep()`、`cpUI.only`。測試 `node sync/test/couple-life-test.mjs`。
  - 已知取捨：交換日記最多拉最近 500 篇、對方分享的心情只有 60 天；時間軸上的日記點進去才能回覆，只看一篇時不會把「新的」清掉。

- **build 30「今天」頁瘦身（2026-12-29）**：`fold()` / `foldOpen()` / `FOLDS`、今天的紀錄先顯示 3 筆（`LOG_SHORT`）、手機打卡格圖示和名字同一行。測試 `node sync/test/today-test.mjs`。
  - 已知取捨：每台裝置各自記哪幾塊打開；沒有移除任何功能，也沒有改面板順序。

- **NATIVE_VERSION 7 有人找你時通知（2026-12-29，PLAN 12.4）**：`Inbox.java`、`GuardReceiver.INBOX`、`GuardState.remindDay()`、`GoalStore.awayDays()`；測試 `bash android-app/test/run-inbox-test.sh`。**還沒在實機跑過**。
  - 這次例外沒有把 minNative 改成 7：網頁用 `guard.status.inbox` 判斷，新舊 App 都能用；改成 7 的話，還沒重新安裝的手機（包括家人的）會停止收網頁更新，也不會主動提示。等每支手機都換好再改也可以。
  - 🙋 使用者要做：每一支手機重新安裝一次 App，允許通知，再請對方戳一下，把 App 關掉等 20～30 分鐘。
- **build 45 好幾天沒來的人（2026-12-29，PLAN 12.4）**：`AWAY`、`welcomeNote()`、`awayDays()`、`lastActive()`、`notifyNote()`、`askNotify()`、`inboxSeen()`、`settings.guard.social`；測試 `node sync/test/away-test.mjs`。
- **build 46 給一般人用（2026-12-30）**：`START_HABITS` / `START_REWARDS`（新的人）、`freshen()`、`autoPlain()` / `plainNote()` / `plainTidy()`（家人的舊帳號）、`codeTab()`、`badgeList()`、`PLAIN`；測試 `node sync/test/plain-test.mjs`。
  - 已知取捨：新的任務從 2026-12-31、每週目標從 2027-01-04 那週起才有；引導裡不再有 LeetCode，要到「設定 → 我有在寫 LeetCode」打開；本季挑戰的弱點還是會輪到「程式」。
- **build 44 避開狀態列和手勢列（2026-12-29，實機回饋）**：全螢幕畫面、圖片、慶祝動畫、提示訊息、橫放的頁首都讓開系統列；日記 / 影劇 / 記帳 / 搜尋上面那排固定在上方。測試 `node sync/test/safe-area-test.mjs`。
- **build 43 日記照片（2026-12-29，PLAN 12.2）**：`PHOTO`、`phAdd()`、`phSend()`、`phSweep()`、`phShare()`、`phView()`、`phZip()`；測試 `node sync/test/photo-test.mjs`、`bash sync/test/run-party-v7-test.sh`。
  - 🙋 使用者要做：在 Supabase SQL Editor 執行 `sync/party-v7.sql`，再在手機上從相簿選一張照片試試（選檔畫面、真的 Storage 都還沒在實機測過）。
  - 已知取捨：App 裡不能「下載全部照片」（WebView 不能存檔），要用電腦瀏覽器；用舊版 App 刪日記時，雲端會留下加密的照片檔。
- **build 42 小優化（2026-12-29，PLAN 12.3 的簡化清單）**：`mergeCloudRows()` 分得出原生端晚到的上傳（`NATIVE_SRC`、`undoAt`）、`contractNudge()` 取代週一的整塊表單、`codeTab()`。
- **build 41 情侶一起記帳（2026-12-29，使用者選的）**：`moneyPanel()`、`moneyPush()`、`moneySettle()`、`moneyCopy()`；測試 `node sync/test/couple-money-test.mjs`、`bash sync/test/run-party-v6-test.sh`。
  - ✅ 使用者已執行 `sync/party-v6.sql`（2026-12-29），兩支手機的測試還沒回報。沒執行時整個功能不顯示，其他照常。
  - 已知取捨：總金額是明文；明細只列最近 3 個月（餘額算全部的）；有人退出再加入，以前的不算。
- **build 40 保留以前的分數（2026-12-29，使用者決定）**：`settings.habitWas`、`keepHabitWas()`、`compute()` 的 `habitAt()`；測試 `node sync/test/habit-score-test.mjs`。更新前就改過、刪過的沒有紀錄，照舊。
- **build 39 情侶的每週回顧（2026-12-29）**：`coupleWeek()`、`coupleWeekPanel()`、`coupleWeekNote()`；測試 `node sync/test/couple-week-test.mjs`。同時重新檢查 build 35～38：`dayMoods()`、`dayCard()` 改成寫了內容的日記心情優先。
- **build 38 簡單模式（2026-12-29）**：`settings.simple`、`isSimple()`、`setSimple()`，跟著帳號同步；測試 `node sync/test/simple-test.mjs`。
- **build 37 10 秒日記（2026-12-29）**：`journal` 事件加 `quick: 1`，`quickRow()`、`quickSave()`、`jPrompt()`；測試 `node sync/test/quick-diary-test.mjs`。只點心情先不給分，要不要給由使用者決定。
- **build 36 刪習慣不影響以前的任務（2026-12-29）**：`settings.goneHabits`、`hadHabit()`、`hadHabitWeek()`、`dropHabit()`。沒改的：刪掉習慣後，那個習慣自己以前的打卡還是變成 0 分（標「習慣已刪除」），改習慣的分數也會重算以前的，要不要改等使用者決定（PLAN 12.3）。
- **build 35 任務包不包含解題（2026-12-29）**：`settings.codeDays`、`codeOn(day)`、`codeWeek(wk)`、`setCode()`；測試 `node sync/test/quest-test.mjs`。
- **build 34 速度（2026-12-29）**：`memIndex()`、`checkUnlocks()` 沒有新徽章時只算一次。
- **build 33 第一次使用的引導（2026-12-29）**：`introStep()` / `introPanel()` / `introSave()`、`settings.code`（任務包不包含解題）、`INTRO_HABITS`；測試 `node sync/test/intro-test.mjs`。
- **build 32 搜尋（2026-12-29）**：`srOpen()` / `srRun()` / `srEntries()`，入口在時間軸和「全部紀錄」；測試 `node sync/test/search-test.mjs`。
- **build 31 穩定性（2026-12-29）**：`netFetch()`、`sbToken()` 只在憑證真的失效時登出、`sw.js` 弱網路和伺服器出錯時用上次存的、空間滿了會提醒、`focusKey()` / `focusBack()` / `dialogBox()`、次要文字對比。測試 `offline-keyboard-test.mjs`、`upgrade-test.mjs`。
  - 已知取捨：網路超過 5 秒沒回應時，網頁會先開上次存的版本，新版下次打開才會看到。
  - **下一步**：等使用者在實機用過 build 26～36。需要使用者決定的：情侶一起記帳（方案在 PLAN 12.1）、照片（PLAN 12.2）、刪改習慣要不要影響以前的分數、簡單模式和簡化項目（PLAN 12.3）。

# TTR 991ES

以 [Numbat](https://github.com/sharkdp/numbat) 為計算核心、按鍵與操作邏輯依照 fx-991ES PLUS（2nd edition）的網頁計算機。
Fork 自 [gulaki/sci-calc](https://github.com/gulaki/sci-calc)。這是非官方的個人專案，與 CASIO 無關。

## 使用

需要 Node.js，不需要安裝其他套件。

```
npm start
```

開啟 http://localhost:8991 。第一次載入後可離線使用，也可安裝成 App。
請不要直接用 `file://` 開啟 `index.html`，瀏覽器會擋下 WebAssembly。

電腦鍵盤可用：數字、`+ - * / ( ) . ^`、Enter（=）、Backspace（DEL）、Esc（AC）與方向鍵。

## 測試

```
npm test
```

測試會逐鍵輸入官方說明書的例題，再比對螢幕結果。另外會在各模式輸入大量隨機按鍵（順序固定，可重現），檢查畫面與狀態是否正常。

## 架構

| 檔案 | 內容 |
| --- | --- |
| `numbat/fx991.nbt` | 以 Numbat 語言寫的計算函式（輸入範圍、錯誤條件） |
| `vendor/numbat/` | Numbat v1.24.0 的 WebAssembly，未修改原始碼 |
| `js/engine.js` | 把算式轉成 Numbat 程式；複數、矩陣、向量、統計、方程式、SOLVE、積分 |
| `js/parser.js` | 解析器，依說明書的 13 級優先順序 |
| `js/exact.js` | 判斷結果能否寫成分數、√ 或 π（只影響顯示方式，數值來自 Numbat） |
| `js/calc.js` | 按鍵、模式與選單 |
| `js/editor.js` | 自然書寫輸入的編輯器 |
| `js/lcd.js` | 96×31 點矩陣螢幕與字型（字型為自行繪製） |
| `js/legends.js` | 按鍵上與按鍵上方的字樣和符號（SVG，座標量自產品照片） |
| `js/panel.js` | LCD 殘影：拖影、未亮點的底影，以及狀態列圖示；間隔為 1 像素，每點 3～7 像素時會補上淡墨，避免筆畫太細（更小的點沒有間隔）；並計算能讓每個點對齊螢幕像素的縮放比例（嵌入其他頁面時，也要用 `snapScale()`、`snapShift()` 決定大小和位置，再呼叫 `panel.resize()`。畫布縮放前的 CSS 寬高必須是整數，且比例為 96:31，也不能加陰影，否則點會對不齊） |

BASE-N 的 and/or/xor/xnor/Not/Neg 是位元運算，Numbat 沒有這類功能，所以由 JavaScript 處理。
積分的區間細分與 SOLVE 的牛頓法迭代由 JavaScript 控制，函數值由 Numbat 計算。

### 重新編譯 Numbat

`.github/workflows/build-numbat.yml` 會從固定的 commit 編譯。下載產出的 `numbat-wasm`，把檔案放到 `vendor/numbat/`，並更新 `sw.js` 的 `VERSION`。

## 與實機的已知差異

規格以[官方線上說明書](https://support.casio.com/global/en/calc/manual/fx-570ESPLUS_991ESPLUS_en/)為準，沒有與實機逐一比對。

- 實機以 15 位十進位計算，Numbat 使用二進位浮點數（f64）。相減抵銷的情況已修正，但第 11 位以後的內部誤差仍可能不同，例如把結果減去顯示值後看剩下的數字。
- Σ 最多 100 萬項，超過會顯示 Time Out。計算速度比實機快，不模擬等待時間。
- 說明書沒有寫明的細節採用推測：三次方程式第一個根的選擇、Ans 是否保留 √ 形式、P/Q/R 取到小數點後 5 位、複數變數在其他模式的處理、部分錯誤的種類，以及部分子選單的文字與排版。
- 單位換算使用 NIST SP 811 的 7 位係數。說明書的例題（cm▸in、g▸oz、°C▸°F）已驗證，其餘係數沒有與實機比對。
- 不模擬：Stack ERROR 的確切容量、算式高度上限（31 點 × 2）。

## 授權

- 本專案：MIT（見 `LICENSE`，原作者 gulaki）
- Numbat：MIT 或 Apache-2.0（見 `vendor/numbat/LICENSE-MIT`、`LICENSE-APACHE`）
- 關機畫面的 Logo 屬於 Taiwan Tech Racing，不在 MIT 授權範圍內

CASIO 與 fx-991ES PLUS 是 CASIO COMPUTER CO., LTD. 的商標。

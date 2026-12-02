#include "Settings.h"
#include "includes.h"
#include "w25qxx.h"
#include "Focus.h"
#include "FocusStore.h"
#include "parseACK.h"
#include "serialLog.h"

// Prototipo per evitare l'errore di "implicit declaration"
static void waitForTouchRelease(void);
static void menuDiagnostics(void);
static void menuXyzDiagnostics(void);
static void menuJogDirections(void);

// Contatore globale dei byte scritti nella flash SPI durante l'ultimo aggiornamento
extern uint32_t g_spiFlashUsedBytes;

SETTINGS infoSettings;

/* Debug override: volatile and disabled after every reboot. */
static uint8_t forceHomingDebugEnabled = 1U;

uint8_t settingsForceHomingDebugEnabled(void)
{
  return forceHomingDebugEnabled;
}

#if HARDWARE_VERSION == V1_0
  #define VER  "V1.0"
#elif HARDWARE_VERSION == V1_1
  #define VER  "V1.1"
#elif HARDWARE_VERSION == V1_2
  #define VER  "V1.2"
#endif

/* --- INIZIO SEZIONE MEMORIA FLASH --- */

// Simboli definiti nel linker script (BIGTREE_TFT35_V1.ld)
extern uint32_t _etext;   // Fine del codice in flash

// Indirizzo di partenza della flash utile (dopo il bootloader)
#define FLASH_START_ADDR  0x08006000UL
// Dimensione totale della flash utile: 256K - 24K = 232K
#define FLASH_TOTAL_SIZE  (232UL * 1024UL)

// Funzione per ottenere la dimensione occupata dal firmware
static uint32_t getFlashUsedSize(void)
{
    return (uint32_t)&_etext - FLASH_START_ADDR;
}

// Legge il JEDEC ID del chip SPI esterno e restituisce la dimensione in byte
static uint32_t getExternalFlashSize(void)
{
    uint32_t id = W25Qxx_ReadID();
    uint8_t capacity = (id >> 16) & 0xFF;
    if (capacity >= 0x10 && capacity <= 0x1F) {
        return (1UL << capacity);
    }
    return 8UL * 1024UL * 1024UL; // Fallback: 8 MB
}

// Funzione che converte un intero in stringa (senza usare my_sprintf)
static void uintToStr(uint32_t value, char *buffer)
{
    char temp[12];
    uint8_t i = 0;
    if (value == 0) {
        buffer[0] = '0';
        buffer[1] = '\0';
        return;
    }
    while (value > 0) {
        temp[i++] = (char)('0' + (value % 10));
        value /= 10;
    }
    uint8_t j = 0;
    while (i > 0) {
        buffer[j++] = temp[--i];
    }
    buffer[j] = '\0';
}

// Funzione che scrive "123 KB" nel buffer
static void formatMemorySize(uint32_t bytes, char *buffer)
{
    uint32_t kb = bytes / 1024;
    uintToStr(kb, buffer);
    char *p = buffer;
    while (*p) p++;
    *p++ = ' ';
    *p++ = 'K';
    *p++ = 'B';
    *p = '\0';
}

void menuMemoryInfo(void)
{
    char totalBuf[32];
    char usedBuf[32];
    char freeBuf[32];
    char percentBuf[16];
    char extTotalBuf[32];
    char extUsedBuf[32];
    char extFreeBuf[32];
    char extPercentBuf[16];
    char extIdBuf[16];

    // Flash interna
    uint32_t total = FLASH_TOTAL_SIZE;
    uint32_t used = getFlashUsedSize();
    uint32_t free = (total > used) ? (total - used) : 0;
    uint8_t percent = (uint8_t)((used * 100) / total);

    formatMemorySize(total, totalBuf);
    formatMemorySize(used, usedBuf);
    formatMemorySize(free, freeBuf);
    uintToStr(percent, percentBuf);
    char *p = percentBuf;
    while (*p) p++;
    *p++ = '%';
    *p = '\0';

    // Flash esterna (SPI)
    uint32_t extTotal = getExternalFlashSize();
    // Usa il contatore reale se disponibile, altrimenti stima
    uint32_t extUsed = g_spiFlashUsedBytes;
    uint32_t extFree = (extTotal > extUsed) ? (extTotal - extUsed) : 0;
    uint8_t extPercent = (uint8_t)((extUsed * 100) / extTotal);

    formatMemorySize(extTotal, extTotalBuf);
    formatMemorySize(extUsed, extUsedBuf);
    formatMemorySize(extFree, extFreeBuf);
    uintToStr(extPercent, extPercentBuf);
    p = extPercentBuf;
    while (*p) p++;
    *p++ = '%';
    *p = '\0';

    uint32_t id = W25Qxx_ReadID();
    const char hex[] = "0123456789ABCDEF";
    extIdBuf[0] = '0';
    extIdBuf[1] = 'x';
    extIdBuf[2] = hex[(id >> 20) & 0xF];
    extIdBuf[3] = hex[(id >> 16) & 0xF];
    extIdBuf[4] = hex[(id >> 12) & 0xF];
    extIdBuf[5] = hex[(id >> 8) & 0xF];
    extIdBuf[6] = hex[(id >> 4) & 0xF];
    extIdBuf[7] = hex[id & 0xF];
    extIdBuf[8] = '\0';

    // Disegno della pagina
    GUI_Clear(BLACK);
    
    // Nome processore
    GUI_DispString(30, 5, (u8 *)"STM32F103VC - 72MHz", 0);
    GUI_DispString(30, 20, (u8 *)"MEMORY INFO", 0);

    // Flash interna
    GUI_DispString(30, 50, (u8 *)"STM32 Flash:", 0);
    GUI_DispString(200, 50, (u8 *)totalBuf, 0);
    GUI_DispString(30, 70, (u8 *)"Used:", 0);
    GUI_DispString(200, 70, (u8 *)usedBuf, 0);
    GUI_DispString(30, 90, (u8 *)"Free:", 0);
    GUI_DispString(200, 90, (u8 *)freeBuf, 0);

    GUI_DrawRect(30, 110, 400, 125);
    uint16_t fillWidth = (uint16_t)((370 * percent) / 100);
    if (fillWidth > 0) {
        GUI_FillRectColor(31, 111, 31 + fillWidth, 124, RED);
    }
    GUI_DispString(410, 110, (u8 *)percentBuf, 0);

    // Flash esterna
    GUI_DispString(30, 140, (u8 *)"SPI Flash:", 0);
    GUI_DispString(200, 140, (u8 *)extTotalBuf, 0);
    GUI_DispString(30, 160, (u8 *)"ID:", 0);
    GUI_DispString(200, 160, (u8 *)extIdBuf, 0);
    GUI_DispString(30, 180, (u8 *)"Used:", 0);
    GUI_DispString(200, 180, (u8 *)extUsedBuf, 0);
    GUI_DispString(30, 200, (u8 *)"Free:", 0);
    GUI_DispString(200, 200, (u8 *)extFreeBuf, 0);

    GUI_DrawRect(30, 220, 400, 235);
    fillWidth = (uint16_t)((370 * extPercent) / 100);
    if (fillWidth > 0) {
        GUI_FillRectColor(31, 221, 31 + fillWidth, 234, BLUE);
    }
    GUI_DispString(410, 220, (u8 *)extPercentBuf, 0);

    GUI_DispString(30, 280, uiText(UI_TEXT_BACK), 0);

    waitForTouchRelease();
}

/* --- FINE SEZIONE MEMORIA FLASH --- */

static void waitForTouchRelease(void)
{
  while(!isPress()) loopProcess();
  while(isPress()) loopProcess();
  infoMenu.cur--;
}

void menuInfo(void)
{
  GUI_Clear(BLACK);
  GUI_DispString(50, 110, (u8 *)("BIGTREETECH TFT35 " VER), 0);
  GUI_DispString(50, 145,
    (u8 *)"K40 Firmware " STRINGIFY(SOFTWARE_VERSION), 0);
  GUI_DispString(50, 180, (u8 *)__DATE__, 0);
  waitForTouchRelease();
}

enum
{
  DEBUG_FORCE_HOMING = 0,
  DEBUG_RESET_FOCUS,
  DEBUG_SD_SERIAL_LOG,
  DEBUG_SAVE_TESTMATJOB,
  DEBUG_BACK
};

static const GUI_RECT diagnosticsTouchRects[] = {
  {35, 72, 445, 108},
  {35, 114, 445, 150},
  {35, 156, 445, 192},
  {35, 198, 445, 234},
  {350, 270, 475, 315}
};

static const GUI_RECT focusResetConfirmRects[] = {
  {45, 190, 220, 250},
  {260, 190, 435, 250}
};

static void diagnosticsNoRedraw(u8 position, u8 pressed)
{
  (void)position;
  (void)pressed;
}

static void diagnosticsDrawPage(void)
{
  char label[64];

  GUI_Clear(BLACK);
  GUI_SetColor(WHITE);
  GUI_SetBkColor(BLACK);
  GUI_DispString(30, 22, (u8 *)"DEBUG TOOLS", 0);

  (void)snprintf(label, sizeof(label), "FORCE HOMING: %s",
                 forceHomingDebugEnabled ? "ON" : "OFF");
  GUI_DrawRect(diagnosticsTouchRects[DEBUG_FORCE_HOMING].x0,
               diagnosticsTouchRects[DEBUG_FORCE_HOMING].y0,
               diagnosticsTouchRects[DEBUG_FORCE_HOMING].x1,
               diagnosticsTouchRects[DEBUG_FORCE_HOMING].y1);
  GUI_DispString(50, 82, (u8 *)label, 0);

  GUI_DrawRect(diagnosticsTouchRects[DEBUG_RESET_FOCUS].x0,
               diagnosticsTouchRects[DEBUG_RESET_FOCUS].y0,
               diagnosticsTouchRects[DEBUG_RESET_FOCUS].x1,
               diagnosticsTouchRects[DEBUG_RESET_FOCUS].y1);
  GUI_DispString(50, 124, (u8 *)"RESET FOCUS DATA", 0);

  (void)snprintf(label, sizeof(label), "SD SERIAL LOG: %s",
                 infoSettings.sdSerialLogEnabled ? "ON" : "OFF");
  GUI_DrawRect(diagnosticsTouchRects[DEBUG_SD_SERIAL_LOG].x0,
               diagnosticsTouchRects[DEBUG_SD_SERIAL_LOG].y0,
               diagnosticsTouchRects[DEBUG_SD_SERIAL_LOG].x1,
               diagnosticsTouchRects[DEBUG_SD_SERIAL_LOG].y1);
  GUI_DispString(50, 166, (u8 *)label, 0);

  (void)snprintf(label, sizeof(label), "SAVE TO SD TESTMATJOB: %s",
                 infoSettings.sdTestMatJobEnabled ? "ON" : "OFF");
  GUI_DrawRect(diagnosticsTouchRects[DEBUG_SAVE_TESTMATJOB].x0,
               diagnosticsTouchRects[DEBUG_SAVE_TESTMATJOB].y0,
               diagnosticsTouchRects[DEBUG_SAVE_TESTMATJOB].x1,
               diagnosticsTouchRects[DEBUG_SAVE_TESTMATJOB].y1);
  GUI_DispString(50, 208, (u8 *)label, 0);
  GUI_DispString(390, 286, (u8 *)"BACK", 0);

  GUI_DispString(30, 250, (u8 *)"XYZ STATUS: OPEN XYZ DIAGNOSTICS", 0);
}

static bool diagnosticsConfirmFocusReset(void)
{
  uint16_t key;
  bool resetOk;

  GUI_Clear(BLACK);
  GUI_SetColor(WHITE);
  GUI_SetBkColor(BLACK);

  GUI_DispString(52, 75, (u8 *)"RESET FOCUS DATA?", 0);
  GUI_DispString(52, 112, (u8 *)"This clears all lens calibration", 0);
  GUI_DispString(52, 136, (u8 *)"and saved material thickness.", 0);

  GUI_DrawRect(45, 190, 220, 250);
  GUI_DispString(94, 212, (u8 *)"CONFIRM", 0);

  GUI_DrawRect(260, 190, 435, 250);
  GUI_DispString(316, 212, (u8 *)"CANCEL", 0);

  while(infoMenu.menu[infoMenu.cur] == menuDiagnostics)
  {
    key = KEY_GetValue(
      sizeof(focusResetConfirmRects) / sizeof(focusResetConfirmRects[0]),
      focusResetConfirmRects);

    if(key == 0U)
    {
      resetOk = FocusStore_Reset();
      if(resetOk)
        focusResetDataCache();

      GUI_Clear(BLACK);
      GUI_SetColor(WHITE);
      GUI_SetBkColor(BLACK);
      GUI_DispString(75, 115,
        (u8 *)(resetOk ? "FOCUS DATA RESET" : "RESET FAILED"), 0);
      GUI_DispString(75, 155, (u8 *)"Tap to return", 0);

      while(!isPress())
        loopProcess();
      while(isPress())
        loopProcess();

      return resetOk;
    }
    else if(key == 1U)
    {
      return false;
    }

    loopProcess();
  }

  return false;
}

static void menuDiagnostics(void)
{
  uint16_t key;

  TSC_ReDrawTouchItem = diagnosticsNoRedraw;
  diagnosticsDrawPage();

  while(infoMenu.menu[infoMenu.cur] == menuDiagnostics)
  {
    key = KEY_GetValue(
      sizeof(diagnosticsTouchRects) / sizeof(diagnosticsTouchRects[0]),
      diagnosticsTouchRects);

    if(key == DEBUG_FORCE_HOMING)
    {
      forceHomingDebugEnabled =
        forceHomingDebugEnabled ? 0U : 1U;
      diagnosticsDrawPage();
    }
    else if(key == DEBUG_RESET_FOCUS)
    {
      (void)diagnosticsConfirmFocusReset();
      diagnosticsDrawPage();
    }
    else if(key == DEBUG_SD_SERIAL_LOG)
    {
      bool previous = infoSettings.sdSerialLogEnabled != 0U;
      bool enable = !previous;
      if(serialLogSetEnabled(enable))
      {
        if(!storePara())
          (void)serialLogSetEnabled(previous);
      }
      diagnosticsDrawPage();
    }
    else if(key == DEBUG_SAVE_TESTMATJOB)
    {
      uint8_t previous = infoSettings.sdTestMatJobEnabled;
      infoSettings.sdTestMatJobEnabled = previous ? 0U : 1U;
      if(!storePara()) infoSettings.sdTestMatJobEnabled = previous;
      diagnosticsDrawPage();
    }
    else if(key == DEBUG_BACK)
    {
      infoMenu.cur--;
      break;
    }

    loopProcess();
  }
}

static void menuCommunication(void)
{
  GUI_Clear(BLACK);
  GUI_DispString(30, 90, (u8 *)"UART: 115200 baud, 8N1", 0);
  GUI_DispString(30, 130,
    (u8 *)(infoHost.connected
      ? "FluidNC: connected"
      : "FluidNC: disconnected"), 0);
  GUI_DispString(30, 250, uiText(UI_TEXT_BACK), 0);
  waitForTouchRelease();
}

#define XYZ_DIAG_REPORT_CHARS 32U
#define XYZ_DIAG_REPORT_ROWS 4U

enum { XYZ_DIAG_BACK = 0, XYZ_DIAG_UP, XYZ_DIAG_DOWN };

static const GUI_RECT xyzDiagnosticsTouchRects[] = {
  {360, 280, 480, 320},
  {415, 60, 480, 98},
  {415, 101, 480, 139}
};

static void xyzDiagnosticsNoRedraw(u8 position, u8 pressed)
{
  (void)position;
  (void)pressed;
}

static bool xyzDiagnosticsLineBreak(char value)
{
  return value == '\r' || value == '\n';
}

static uint16_t xyzDiagnosticsReportLineCount(const PARSEACK_DIAGNOSTICS *diagnostics)
{
  uint16_t rows = 0;
  uint16_t offset = 0;
  while(offset < diagnostics->serialReportLength)
  {
    while(offset < diagnostics->serialReportLength
      && xyzDiagnosticsLineBreak(diagnostics->serialReport[offset]))
      offset++;
    if(offset >= diagnostics->serialReportLength) break;

    rows++;
    uint16_t chars = 0;
    while(offset < diagnostics->serialReportLength
      && !xyzDiagnosticsLineBreak(diagnostics->serialReport[offset])
      && chars < XYZ_DIAG_REPORT_CHARS)
    {
      offset++;
      chars++;
    }
  }
  return rows == 0 ? 1 : rows;
}

static bool xyzDiagnosticsGetReportLine(const PARSEACK_DIAGNOSTICS *diagnostics,
                                        uint16_t targetRow, char *line)
{
  if(diagnostics->serialReportLength == 0)
  {
    if(targetRow != 0) return false;
    strcpy(line, "NO SERIAL REPORT");
    return true;
  }

  uint16_t offset = 0;
  uint16_t row = 0;
  while(offset < diagnostics->serialReportLength)
  {
    while(offset < diagnostics->serialReportLength
      && xyzDiagnosticsLineBreak(diagnostics->serialReport[offset]))
      offset++;
    if(offset >= diagnostics->serialReportLength) break;

    uint16_t start = offset;
    uint16_t chars = 0;
    while(offset < diagnostics->serialReportLength
      && !xyzDiagnosticsLineBreak(diagnostics->serialReport[offset])
      && chars < XYZ_DIAG_REPORT_CHARS)
    {
      offset++;
      chars++;
    }

    if(row == targetRow)
    {
      memcpy(line, diagnostics->serialReport + start, chars);
      line[chars] = '\0';
      return true;
    }
    row++;
  }
  return false;
}

static void xyzDiagnosticsDrawReport(const PARSEACK_DIAGNOSTICS *diagnostics,
                                     uint16_t firstRow)
{
  char line[XYZ_DIAG_REPORT_CHARS + 1];
  const uint16_t maxFirstRow =
    xyzDiagnosticsReportLineCount(diagnostics) > XYZ_DIAG_REPORT_ROWS
      ? xyzDiagnosticsReportLineCount(diagnostics) - XYZ_DIAG_REPORT_ROWS : 0;
  if(firstRow > maxFirstRow) firstRow = maxFirstRow;

  GUI_FillRectColor(365, 38, 430, 62, BLACK);
  GUI_DispString(365, 38,
    (u8 *)(diagnostics->serialReportComplete ? "YES" : "NO"), 0);

  for(uint16_t row = 0; row < XYZ_DIAG_REPORT_ROWS; row++)
  {
    const uint16_t y = 62 + row * BYTE_HEIGHT;
    GUI_FillRectColor(20, y, 404, y + BYTE_HEIGHT, BLACK);
    if(xyzDiagnosticsGetReportLine(diagnostics, firstRow + row, line))
      GUI_DispString(20, y, (u8 *)line, 0);
  }
}

static void xyzDiagnosticsDrawTextValue(uint16_t x, uint16_t y,
                                        uint16_t width, const char *text)
{
  GUI_FillRectColor(x, y, x + width, y + BYTE_HEIGHT, BLACK);
  GUI_DispString(x, y, (u8 *)text, 0);
}

static bool xyzDiagnosticsValuesInRange(const PARSEACK_DIAGNOSTICS *diagnostics)
{
  for(uint8_t axis = 0; axis < 3; axis++)
  {
    const float value = diagnostics->mpos[axis];
    if(value != value || value < -100000.0f || value > 100000.0f)
      return false;
  }
  return diagnostics->mposValuesAvailable;
}

static void xyzDiagnosticsDrawAxisValue(uint16_t x, uint16_t y,
                                        const PARSEACK_DIAGNOSTICS *diagnostics,
                                        uint8_t axis)
{
  GUI_FillRectColor(x, y, x + 132, y + BYTE_HEIGHT, BLACK);
  if(diagnostics->mposValuesAvailable && xyzDiagnosticsValuesInRange(diagnostics))
    GUI_DispFloat(x, y, diagnostics->mpos[axis], 6, 3);
  else
    GUI_DispString(x, y,
      (u8 *)(diagnostics->mposFieldFound
        ? (diagnostics->numericParseOk ? "INVALID" : "ERROR") : "N/A"), 0);
}

static void xyzDiagnosticsFormatAge(uint64_t ageMs, char *text)
{
  char reversed[20];
  uint8_t digits = 0;
  do
  {
    reversed[digits++] = (char)('0' + ageMs % 10U);
    ageMs /= 10U;
  } while(ageMs != 0U);

  uint8_t length = 0;
  while(digits > 0U)
    text[length++] = reversed[--digits];
  strcpy(text + length, " ms");
}

static void xyzDiagnosticsDrawAge(const PARSEACK_DIAGNOSTICS *diagnostics)
{
  char ageText[24];
  if(diagnostics->snapshotEverValid)
    xyzDiagnosticsFormatAge(diagnostics->snapshotAgeMs, ageText);
  else
    strcpy(ageText, "N/A ms");
  xyzDiagnosticsDrawTextValue(80, 256, 280, ageText);
}

static void xyzDiagnosticsDrawSnapshot(const PARSEACK_DIAGNOSTICS *diagnostics)
{
  xyzDiagnosticsDrawTextValue(205, 232, 72,
    diagnostics->snapshotValid ? "YES" : "NO");
  xyzDiagnosticsDrawTextValue(380, 232, 72,
    diagnostics->snapshotFresh ? "YES" : "NO");
}

static void xyzDiagnosticsDrawParsed(const PARSEACK_DIAGNOSTICS *diagnostics)
{
  GUI_FillRectColor(98, 160, 230, 160 + BYTE_HEIGHT, BLACK);
  GUI_DispLenString(98, 160,
    (u8 *)(diagnostics->statusReportValid && diagnostics->state[0] != '\0'
      ? diagnostics->state : "N/A"), 0, 11);
  xyzDiagnosticsDrawTextValue(400, 160, 60,
    diagnostics->stateRecognized ? "YES" : "NO");
  xyzDiagnosticsDrawTextValue(158, 184, 60,
    diagnostics->mposFieldFound ? "YES" : "NO");
  xyzDiagnosticsDrawTextValue(355, 184, 72,
    diagnostics->numericParseOk ? "OK" : "ERROR");

  xyzDiagnosticsDrawAxisValue(24, 208, diagnostics, 0);
  xyzDiagnosticsDrawAxisValue(184, 208, diagnostics, 1);
  xyzDiagnosticsDrawAxisValue(344, 208, diagnostics, 2);
  xyzDiagnosticsDrawSnapshot(diagnostics);
}

static void xyzDiagnosticsDrawFrame(void)
{
  GUI_Clear(BLACK);
  GUI_SetColor(WHITE);
  GUI_SetBkColor(BLACK);
  GUI_DispString(10, 8, (u8 *)"XYZ DIAGNOSTICS", 0);
  GUI_DispString(20, 38, (u8 *)"SERIAL REPORT", 0);
  GUI_DispString(250, 38, (u8 *)"COMPLETE:", 0);
  GUI_DispString(425, 68, (u8 *)"UP", 0);
  GUI_DispString(417, 106, (u8 *)"DOWN", 0);

  GUI_DispString(20, 160, (u8 *)"STATE:", 0);
  GUI_DispString(250, 160, (u8 *)"RECOGNIZED:", 0);
  GUI_DispString(20, 184, (u8 *)"MPOS FIELD:", 0);
  GUI_DispString(250, 184, (u8 *)"NUMERIC:", 0);
  GUI_DispString(0, 208, (u8 *)"X:", 0);
  GUI_DispString(160, 208, (u8 *)"Y:", 0);
  GUI_DispString(320, 208, (u8 *)"Z:", 0);
  GUI_DispString(20, 232, (u8 *)"SNAPSHOT VALID:", 0);
  GUI_DispString(300, 232, (u8 *)"FRESH:", 0);
  GUI_DispString(20, 256, (u8 *)"AGE:", 0);
  GUI_DispString(390, 286, (u8 *)"BACK", 0);
}

static void menuXyzDiagnostics(void)
{
  const uint16_t previousColor = GUI_GetColor();
  const uint16_t previousBkColor = GUI_GetBkColor();
  PARSEACK_DIAGNOSTICS diagnostics;
  uint16_t firstReportRow = 0;
  uint32_t lastRefresh = 0;
  uint64_t lastAgeBucket = 0;
  KEY_VALUES key = KEY_IDLE;

  TSC_ReDrawTouchItem = xyzDiagnosticsNoRedraw;
  parseAckGetDiagnostics(&diagnostics, 100U);
  xyzDiagnosticsDrawFrame();
  xyzDiagnosticsDrawReport(&diagnostics, firstReportRow);
  xyzDiagnosticsDrawParsed(&diagnostics);
  xyzDiagnosticsDrawAge(&diagnostics);
  lastRefresh = OS_GetTime();
  lastAgeBucket = diagnostics.snapshotAgeMs / 100ULL;

  while(infoMenu.menu[infoMenu.cur] == menuXyzDiagnostics)
  {
    key = (KEY_VALUES)KEY_GetValue(
      sizeof(xyzDiagnosticsTouchRects) / sizeof(xyzDiagnosticsTouchRects[0]),
      xyzDiagnosticsTouchRects);
    if((uint16_t)key == XYZ_DIAG_BACK)
    {
      infoMenu.cur--;
      break;
    }
    if((uint16_t)key == XYZ_DIAG_UP && firstReportRow > 0)
    {
      firstReportRow--;
      xyzDiagnosticsDrawReport(&diagnostics, firstReportRow);
    }
    else if((uint16_t)key == XYZ_DIAG_DOWN)
    {
      const uint16_t rows = xyzDiagnosticsReportLineCount(&diagnostics);
      const uint16_t maxFirstRow =
        rows > XYZ_DIAG_REPORT_ROWS ? rows - XYZ_DIAG_REPORT_ROWS : 0;
      if(firstReportRow < maxFirstRow)
      {
        firstReportRow++;
        xyzDiagnosticsDrawReport(&diagnostics, firstReportRow);
      }
    }

    if((OS_GetTime() - lastRefresh) >= 25U)
    {
      PARSEACK_DIAGNOSTICS latest;
      parseAckGetDiagnostics(&latest, 100U);
      const bool reportChanged =
        latest.reportGeneration != diagnostics.reportGeneration;
      if(reportChanged)
      {
        diagnostics = latest;
        const uint16_t rows = xyzDiagnosticsReportLineCount(&diagnostics);
        const uint16_t maxFirstRow =
          rows > XYZ_DIAG_REPORT_ROWS ? rows - XYZ_DIAG_REPORT_ROWS : 0;
        if(firstReportRow > maxFirstRow) firstReportRow = maxFirstRow;
        xyzDiagnosticsDrawReport(&diagnostics, firstReportRow);
        xyzDiagnosticsDrawParsed(&diagnostics);
        xyzDiagnosticsDrawAge(&diagnostics);
        lastAgeBucket = diagnostics.snapshotAgeMs / 100ULL;
      }
      else
      {
        if(latest.snapshotValid != diagnostics.snapshotValid
          || latest.snapshotFresh != diagnostics.snapshotFresh
          || latest.snapshotEverValid != diagnostics.snapshotEverValid)
          xyzDiagnosticsDrawSnapshot(&latest);
        diagnostics = latest;
      }

      const uint64_t ageBucket = diagnostics.snapshotAgeMs / 100ULL;
      if(!reportChanged && ageBucket != lastAgeBucket)
      {
        xyzDiagnosticsDrawAge(&diagnostics);
        lastAgeBucket = ageBucket;
      }
      lastRefresh = OS_GetTime();
    }
    loopProcess();
  }

  GUI_SetColor(previousColor);
  GUI_SetBkColor(previousBkColor);
}

/* SETUP uses the same clean text-button style as ADVANCED SETUP. */
static const GUI_RECT settingsTouchRects[] = {
  {35, 55, 445, 91},
  {35, 99, 445, 135},
  {35, 143, 445, 179},
  {35, 187, 445, 223},
  {35, 231, 445, 267},
  {350, 276, 475, 315}
};

static void settingsNoRedraw(u8 position, u8 pressed)
{
  (void)position;
  (void)pressed;
}

static void settingsDrawButton(const GUI_RECT *rect, const char *label)
{
  GUI_DrawRect(rect->x0, rect->y0, rect->x1, rect->y1);
  GUI_DispString(rect->x0 + 14, rect->y0 + 11, (u8 *)label, 0);
}

void menuSettings(void)
{
  uint16_t key;

  TSC_ReDrawTouchItem = settingsNoRedraw;
  GUI_Clear(BLACK);
  GUI_SetColor(WHITE);
  GUI_SetBkColor(BLACK);

  GUI_DispString(25, 20, (u8 *)"SETUP", 0);
  settingsDrawButton(&settingsTouchRects[0], "TOUCHSCREEN CALIBRATION");
  settingsDrawButton(&settingsTouchRects[1], "COMMUNICATION");
  settingsDrawButton(&settingsTouchRects[2], "SCREEN INFORMATION");
  settingsDrawButton(&settingsTouchRects[3], "MEMORY INFORMATION");
  settingsDrawButton(&settingsTouchRects[4], "ADVANCED SETUP");
  settingsDrawButton(&settingsTouchRects[5], "BACK");

  while(infoMenu.menu[infoMenu.cur] == menuSettings)
  {
    key = KEY_GetValue(
      sizeof(settingsTouchRects) / sizeof(settingsTouchRects[0]),
      settingsTouchRects);

    switch(key)
    {
      case 0:
        TSC_Calibration();
        (void)storePara();
        /* Restore this page after the calibration screen. */
        GUI_Clear(BLACK);
        GUI_SetColor(WHITE);
        GUI_SetBkColor(BLACK);
        GUI_DispString(25, 20, (u8 *)"SETUP", 0);
        settingsDrawButton(&settingsTouchRects[0], "TOUCHSCREEN CALIBRATION");
        settingsDrawButton(&settingsTouchRects[1], "COMMUNICATION");
        settingsDrawButton(&settingsTouchRects[2], "SCREEN INFORMATION");
        settingsDrawButton(&settingsTouchRects[3], "MEMORY INFORMATION");
        settingsDrawButton(&settingsTouchRects[4], "ADVANCED SETUP");
        settingsDrawButton(&settingsTouchRects[5], "BACK");
        break;
      case 1:
        infoMenu.menu[++infoMenu.cur] = menuCommunication;
        break;
      case 2:
        infoMenu.menu[++infoMenu.cur] = menuInfo;
        break;
      case 3:
        infoMenu.menu[++infoMenu.cur] = menuMemoryInfo;
        break;
      case 4:
        infoMenu.menu[++infoMenu.cur] = menuDevelopmentOptions;
        break;
      case 5:
        infoMenu.cur--;
        break;
      default:
        break;
    }
    loopProcess();
  }
}

/* ============================================================
 * DEVELOPMENT OPTIONS
 * ============================================================ */

static const GUI_RECT developmentTouchRects[] = {
  {35, 65, 445, 108},
  {35, 118, 445, 161},
  {35, 171, 445, 214},
  {350, 270, 475, 315}
};

static const GUI_RECT jogDirectionTouchRects[] = {
  {35, 65, 445, 112},
  {35, 122, 445, 169},
  {35, 179, 445, 226},
  {350, 270, 475, 315}
};

static const GUI_RECT sdLogTouchRects[] = {
  {35, 105, 445, 165},
  {350, 270, 475, 315}
};

static bool sdLogStartFailed = false;

static void developmentNoRedraw(u8 position, u8 pressed)
{
  (void)position;
  (void)pressed;
}

static void developmentDrawButton(const GUI_RECT *rect,
                                  const char *label)
{
  GUI_DrawRect(rect->x0, rect->y0, rect->x1, rect->y1);
  GUI_DispString(rect->x0 + 14, rect->y0 + 15, (u8 *)label, 0);
}

static bool developmentSaveFailed = false;

static void developmentDrawAdvancedButton(const GUI_RECT *rect,
                                          const char *label)
{
  uint16_t height = (uint16_t)(rect->y1 - rect->y0 + 1U);
  uint16_t textY = (uint16_t)(rect->y0 +
      ((height > BYTE_HEIGHT) ? ((height - BYTE_HEIGHT) / 2U) : 0U));

  GUI_DrawRect(rect->x0, rect->y0, rect->x1, rect->y1);
  GUI_DispString(rect->x0 + 14U, textY, (u8 *)label, 0);
}

static void developmentDrawAdvancedPage(void)
{
  GUI_Clear(BLACK);
  GUI_SetColor(WHITE);
  GUI_SetBkColor(BLACK);

  GUI_DispString(25, 20, (u8 *)"ADVANCED SETUP", 0);
  developmentDrawAdvancedButton(&developmentTouchRects[0], "JOG DIRECTIONS");
  developmentDrawAdvancedButton(&developmentTouchRects[1], "XYZ DIAGNOSTICS");
  developmentDrawAdvancedButton(&developmentTouchRects[2], "DEBUG TOOLS");
  developmentDrawAdvancedButton(&developmentTouchRects[3], "BACK");

  GUI_DispString(25, 246, (u8 *)(developmentSaveFailed
    ? "SETTING SAVE FAILED" : "G-CODE COPY: SD:/TESTMAT/"), 0);
}

void menuDevelopmentOptions(void)
{
  uint16_t key;

  TSC_ReDrawTouchItem = developmentNoRedraw;
  developmentSaveFailed = false;
  developmentDrawAdvancedPage();

  while(infoMenu.menu[infoMenu.cur] == menuDevelopmentOptions)
  {
    key = KEY_GetValue(
      sizeof(developmentTouchRects) / sizeof(developmentTouchRects[0]),
      developmentTouchRects);

    if(key == 0U)
      infoMenu.menu[++infoMenu.cur] = menuJogDirections;
    else if(key == 1U)
      infoMenu.menu[++infoMenu.cur] = menuXyzDiagnostics;
    else if(key == 2U)
      infoMenu.menu[++infoMenu.cur] = menuDiagnostics;
    else if(key == 3U)
    {
      infoMenu.cur--;
      break;
    }

    loopProcess();
  }
}

static void jogDirectionBuildLabel(char axis, bool positive,
                                   float travel, bool read,
                                   char *label)
{
  char wholeText[12];
  uint32_t hundredths;
  uint32_t whole;
  uint32_t fraction;
  uint8_t pos = 0U;

  label[pos++] = axis;
  label[pos++] = ':';
  label[pos++] = ' ';
  label[pos++] = '0';
  label[pos++] = ' ';
  label[pos++] = 'T';
  label[pos++] = 'O';
  label[pos++] = ' ';

  if(!read)
  {
    const char waiting[] = "READING...";
    uint8_t i = 0U;
    while(waiting[i] != '\0') label[pos++] = waiting[i++];
    label[pos] = '\0';
    return;
  }

  label[pos++] = positive ? '+' : '-';
  hundredths = (uint32_t)(travel * 100.0f + 0.5f);
  whole = hundredths / 100U;
  fraction = hundredths % 100U;
  uintToStr(whole, wholeText);
  for(uint8_t i = 0U; wholeText[i] != '\0'; i++)
    label[pos++] = wholeText[i];
  label[pos++] = '.';
  label[pos++] = (char)('0' + fraction / 10U);
  label[pos++] = (char)('0' + fraction % 10U);
  label[pos] = '\0';
}

static void jogDirectionDraw(void)
{
  char labels[3][32];
  float travel = 0.0f;
  bool read;

  GUI_Clear(BLACK);
  GUI_SetColor(WHITE);
  GUI_SetBkColor(BLACK);

  GUI_DispString(25, 20, (u8 *)"JOG DIRECTIONS - MACHINE POS", 0);

  read = parseAckGetAxisMaxTravel('X', &travel);
  jogDirectionBuildLabel('X', infoSettings.jogXPositive, travel, read, labels[0]);
  read = parseAckGetAxisMaxTravel('Y', &travel);
  jogDirectionBuildLabel('Y', infoSettings.jogYPositive, travel, read, labels[1]);
  read = parseAckGetAxisMaxTravel('Z', &travel);
  jogDirectionBuildLabel('Z', infoSettings.jogZPositive, travel, read, labels[2]);

  developmentDrawButton(&jogDirectionTouchRects[0], labels[0]);
  developmentDrawButton(&jogDirectionTouchRects[1], labels[1]);
  developmentDrawButton(&jogDirectionTouchRects[2], labels[2]);
  developmentDrawButton(&jogDirectionTouchRects[3], "BACK");

  GUI_DispString(25, 245, (u8 *)"Tap an axis to reverse its MPos range", 0);
}

static void menuJogDirections(void)
{
  uint16_t key;
  uint8_t lastTravelMask = 0xFFU;

  TSC_ReDrawTouchItem = developmentNoRedraw;
  jogDirectionDraw();

  while(infoMenu.menu[infoMenu.cur] == menuJogDirections)
  {
    uint8_t travelMask = 0U;
    if(parseAckAxisTravelValid('X')) travelMask |= 0x01U;
    if(parseAckAxisTravelValid('Y')) travelMask |= 0x02U;
    if(parseAckAxisTravelValid('Z')) travelMask |= 0x04U;
    if(travelMask != lastTravelMask)
    {
      lastTravelMask = travelMask;
      jogDirectionDraw();
    }

    key = KEY_GetValue(
      sizeof(jogDirectionTouchRects) / sizeof(jogDirectionTouchRects[0]),
      jogDirectionTouchRects);

    if(key == 0U)
    {
      infoSettings.jogXPositive = !infoSettings.jogXPositive;
      (void)storePara();
      jogDirectionDraw();
    }
    else if(key == 1U)
    {
      infoSettings.jogYPositive = !infoSettings.jogYPositive;
      (void)storePara();
      jogDirectionDraw();
    }
    else if(key == 2U)
    {
      infoSettings.jogZPositive = !infoSettings.jogZPositive;
      (void)storePara();
      jogDirectionDraw();
    }
    else if(key == 3U)
    {
      infoMenu.cur--;
      break;
    }

    loopProcess();
  }
}


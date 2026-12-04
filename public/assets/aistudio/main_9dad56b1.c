#include "includes.h"
#include "parseACK.h"
#include "GrblComm.h"
#include "ControllerMonitor.h"
#include "SceneAssets.h"
#include "ui_draw.h"
#include "touch_process.h"

HOST  infoHost;  // Controller connection/RX state
MENU  infoMenu;  // Menu structure

/* Startup handshake: keep the logo visible until the controller is usable. */
#define STARTUP_LOGO_DURATION_TICKS       300U  /* 3 seconds */
#define STARTUP_CONTROLLER_TIMEOUT_TICKS 1000U /* 10 seconds */
#define STARTUP_STATUS_MAX_AGE            100U  /* 1 second */
#define STARTUP_WAKE_TIMEOUT_TICKS         50U  /* 500 ms before first wake */
#define STARTUP_RETRY_INTERVAL_TICKS      500U  /* 5 s between retries */
#define STARTUP_ERROR_REFRESH_TICKS        20U  /* 200 ms between error redraws */

/* No-op touch callback used while the logo is displayed, so a stray touch
 * during the boot handshake cannot change infoMenu through a scene callback.
 * This suppresses scene redraw callbacks only; KEY_GetValue() is never
 * reached because menuMain() is not running during the handshake. */
static void startupTouchNoOp(u8 position, u8 pressed)
{
  (void)position;
  (void)pressed;
}


/* The logo is only a logo. Controller identification belongs on the dedicated
 * CONTROLLER STARTUP screen, and must use the exact firmware family parsed
 * from the controller response (grblHAL or FluidNC). */
static char startupShownController[48] = "";
static char startupShownFirmware[56] = "";
static char startupShownLink[32] = "";
static bool startupScreenDrawn = false;

/* Build compact, axis-specific diagnostics for the startup failure page.
 * Empty strings mean that category has already been read successfully. */
static void startupBuildMissingSettings(char *feedLine, size_t feedSize,
                                        char *travelLine, size_t travelSize,
                                        char *homingLine, size_t homingSize)
{
  static const char axes[] = "XYZ";
  size_t used;
  bool any = false;
  feedLine[0] = '\0';
  travelLine[0] = '\0';
  homingLine[0] = '\0';

  (void)snprintf(feedLine, feedSize, "FEED RATE:");
  used = strlen(feedLine);
  for(size_t i = 0U; i < 3U; i++)
  {
    if(!parseAckAxisFeedRateValid(axes[i]))
    {
      (void)snprintf(feedLine + used, feedSize - used, " %c", axes[i]);
      used = strlen(feedLine);
      any = true;
    }
  }
  if(!any) feedLine[0] = '\0';

  any = false;
  (void)snprintf(travelLine, travelSize, "TRAVEL:");
  used = strlen(travelLine);
  for(size_t i = 0U; i < 3U; i++)
  {
    if(!parseAckAxisTravelValid(axes[i]))
    {
      (void)snprintf(travelLine + used, travelSize - used, " %c", axes[i]);
      used = strlen(travelLine);
      any = true;
    }
  }
  if(!any) travelLine[0] = '\0';

  if(strcmp(parseAckControllerName(), "grblHAL") == 0)
  {
    static const unsigned settings[] = {22U, 44U, 45U, 46U};
    any = false;
    (void)snprintf(homingLine, homingSize, "HOMING:");
    used = strlen(homingLine);
    for(size_t i = 0U; i < sizeof(settings) / sizeof(settings[0]); i++)
    {
      int value;
      if(!parseAckGetGrblHalHomingSetting(settings[i], &value))
      {
        (void)snprintf(homingLine + used, homingSize - used,
                       " $%u", settings[i]);
        used = strlen(homingLine);
        any = true;
      }
    }
    if(!any) homingLine[0] = '\0';
  }
}

static void startupDrawValidationInfo(void)
{
  char controllerLine[48];
  char firmwareLine[56];
  char linkLine[32];
  char version[40];
  const char *controller = parseAckControllerName();
  const bool haveVersion =
      parseAckGetControllerFirmwareVersion(version, sizeof(version));
  const bool identified =
      controller != NULL
      && (strcmp(controller, "grblHAL") == 0
          || strcmp(controller, "FluidNC") == 0);

  (void)snprintf(controllerLine, sizeof(controllerLine), "%s",
                 identified ? controller : "IDENTIFICATION PENDING");
  if(haveVersion)
    (void)snprintf(firmwareLine, sizeof(firmwareLine), "FIRMWARE VERSION: %.30s", version);
  else
    (void)snprintf(firmwareLine, sizeof(firmwareLine), "FIRMWARE VERSION: READING...");
  (void)snprintf(linkLine, sizeof(linkLine), "%s",
                 parseAckStatusFresh(STARTUP_STATUS_MAX_AGE)
                   ? "COMMUNICATION: CONNECTED" : "COMMUNICATION: WAITING");

  if(!startupScreenDrawn)
  {
    GUI_Clear(0x1082U);
    GUI_FillRectColor(0U, 0U, 480U, 48U, 0x212A);
    GUI_FillRectColor(0U, 47U, 480U, 51U, 0x05B3U);
    GUI_SetColor(WHITE);
    GUI_SetBkColor(0x212AU);
    GUI_DispString(18U, 16U, (u8 *)"CONTROLLER STARTUP", 0);

    GUI_FillRectColor(18U, 76U, 462U, 148U, 0x212AU);
    GUI_FillRectColor(18U, 158U, 462U, 224U, 0x212AU);
    GUI_FillRectColor(18U, 234U, 462U, 278U, 0x212AU);
    GUI_FillRectColor(18U, 76U, 24U, 148U, 0x07E0U);
    GUI_FillRectColor(18U, 158U, 24U, 224U, 0x05B3U);
    GUI_FillRectColor(18U, 234U, 24U, 278U, 0xFD20U);
    startupScreenDrawn = true;
  }

  if(strcmp(startupShownController, controllerLine) != 0)
  {
    (void)snprintf(startupShownController, sizeof(startupShownController),
                   "%s", controllerLine);
    GUI_FillRectColor(30U, 84U, 450U, 140U, 0x212AU);
    GUI_SetColor(0x07E0U);
    GUI_SetBkColor(0x212AU);
    GUI_DispString(42U, 91U, (u8 *)"CONTROLLER IDENTIFIED", 0);
    GUI_SetColor(WHITE);
    GUI_DispString(42U, 115U, (u8 *)startupShownController, 0);
  }

  if(strcmp(startupShownFirmware, firmwareLine) != 0)
  {
    (void)snprintf(startupShownFirmware, sizeof(startupShownFirmware),
                   "%s", firmwareLine);
    GUI_FillRectColor(30U, 166U, 450U, 216U, 0x212AU);
    GUI_SetColor(0x7DFFU);
    GUI_SetBkColor(0x212AU);
    GUI_DispString(42U, 180U, (u8 *)startupShownFirmware, 0);
  }

  if(strcmp(startupShownLink, linkLine) != 0)
  {
    (void)snprintf(startupShownLink, sizeof(startupShownLink), "%s", linkLine);
    GUI_FillRectColor(30U, 242U, 450U, 270U, 0x212AU);
    GUI_SetColor(parseAckStatusFresh(STARTUP_STATUS_MAX_AGE) ? 0x07E0U : 0xFD20U);
    GUI_SetBkColor(0x212AU);
    GUI_DispString(42U, 248U, (u8 *)startupShownLink, 0);
  }
}

static void startupShowFailure(const char *failure)
{
  char stateLine[40];
  char feedLine[32];
  char travelLine[32];
  char homingLine[40];
  const char *state = parseAckMachineState();
  startupBuildMissingSettings(feedLine, sizeof(feedLine),
                              travelLine, sizeof(travelLine),
                              homingLine, sizeof(homingLine));
  (void)snprintf(stateLine, sizeof(stateLine), "LAST STATE: %.15s", state);

  GUI_Clear(0x1082U);
  GUI_FillRectColor(0U, 0U, 480U, 48U, 0x7800U);
  GUI_FillRectColor(0U, 47U, 480U, 51U, 0xF800U);
  GUI_SetColor(WHITE);
  GUI_SetBkColor(0x7800U);
  GUI_DispString(18U, 16U, (u8 *)"CONTROLLER STARTUP FAILED", 0);

  GUI_FillRectColor(18U, 68U, 462U, 116U, 0x212AU);
  GUI_SetColor(0xFD20U);
  GUI_SetBkColor(0x212AU);
  GUI_DispString(32U, 83U, (u8 *)failure, 0);

  GUI_FillRectColor(18U, 126U, 462U, 154U, 0x212AU);
  GUI_SetColor(WHITE);
  GUI_SetBkColor(0x212AU);
  GUI_DispString(32U, 133U, (u8 *)stateLine, 0);

  GUI_FillRectColor(18U, 164U, 462U, 258U, 0x212AU);
  GUI_SetColor(0x7DFFU);
  GUI_SetBkColor(0x212AU);
  GUI_DispString(32U, 171U, (u8 *)"MISSING SETTINGS", 0);
  GUI_SetColor(0xFD20U);
  if(feedLine[0] != '\0') GUI_DispString(32U, 193U, (u8 *)feedLine, 0);
  if(travelLine[0] != '\0') GUI_DispString(32U, 213U, (u8 *)travelLine, 0);
  if(homingLine[0] != '\0') GUI_DispString(32U, 233U, (u8 *)homingLine, 0);
  if(feedLine[0] == '\0' && travelLine[0] == '\0' && homingLine[0] == '\0')
  {
    GUI_SetColor(WHITE);
    GUI_DispString(32U, 205U, (u8 *)"CHECK CONTROLLER AND SERIAL LINK", 0);
  }

  GUI_SetColor(0x7DFFU);
  GUI_SetBkColor(0x1082U);
  GUI_DispString(118U, 278U, (u8 *)"AUTOMATIC RETRY IN PROGRESS...", 0);
}

/* Wrapper around startupShowFailure() that suppresses redundant redraws.
 * The diagnostic screen is fully cleared and repainted on every call, so
 * calling it at a fixed refresh rate produces visible flickering when
 * nothing has actually changed (e.g. a silent controller keeping the state
 * at "---"). Only repaint when either the failure text or the last-known
 * machine state differs from what is currently on screen.
 *
 * lastFailure/lastState must be caller-owned buffers initialized to empty
 * strings; they are updated in place to reflect what was last painted.
 * Returns true when a repaint was performed. */
static bool startupShowFailureIfChanged(const char *failure,
                                        char *lastFailure, size_t lastFailureSize,
                                        char *lastState, size_t lastStateSize)
{
  const char *state = parseAckMachineState();
  char feedLine[32];
  char travelLine[32];
  char homingLine[40];
  char details[112];
  static char lastDetails[112] = "";
  const bool failureChanged = (strncmp(lastFailure, failure, lastFailureSize) != 0);
  const bool stateChanged   = (strncmp(lastState, state, lastStateSize) != 0);

  startupBuildMissingSettings(feedLine, sizeof(feedLine),
                              travelLine, sizeof(travelLine),
                              homingLine, sizeof(homingLine));
  (void)snprintf(details, sizeof(details), "%.31s|%.31s|%.39s",
                 feedLine, travelLine, homingLine);
  if(!failureChanged && !stateChanged && strcmp(lastDetails, details) == 0)
    return false;

  (void)snprintf(lastFailure, lastFailureSize, "%s", failure);
  (void)snprintf(lastState, lastStateSize, "%s", state);
  (void)snprintf(lastDetails, sizeof(lastDetails), "%s", details);
  startupShowFailure(failure);
  return true;
}

/* Returns true when the controller is usable: fresh Idle status plus all
 * axis travel/feed-rate caches populated. Used by both the initial handshake
 * and the post-timeout retry loop. */
static bool startupControllerReady(void)
{
  return parseAckStatusFresh(STARTUP_STATUS_MAX_AGE)
      && strcmp(parseAckMachineState(), "Idle") == 0
      && parseAckAllAxisTravelValid()
      && parseAckAllAxisFeedRatesValid()
      && strcmp(parseAckControllerName(), "Controller") != 0
      && (strcmp(parseAckControllerName(), "grblHAL") != 0
          || parseAckAllGrblHalHomingSettingsValid());
}

static void startupConnectController(void)
{
  const u32 startedAt = OS_GetTime();
  u32 wakeRetryAt = 0U;
  u32 holdRetryAt = 0U;
  u32 unlockRetryAt = 0U;
  bool statusReportLevelQueued = false;
  const char *failure = "CONNECTION TIMEOUT";

  /* Save/restore infoMenu.cur around loopProcess(): a stray touch during the
   * boot handshake must not leave the menu cursor on an unexpected scene. */
  const u8 savedMenuCur = infoMenu.cur;

  /* Replace the logo with the dedicated controller-identification page. */
  startupDrawValidationInfo();

  for(;;)
  {
    const char *state;
    bool fresh;
    const u32 elapsed = (u32)(OS_GetTime() - startedAt);

    if(elapsed >= STARTUP_CONTROLLER_TIMEOUT_TICKS)
      break;

    loopProcess();
    startupDrawValidationInfo();
    fresh = parseAckStatusFresh(STARTUP_STATUS_MAX_AGE);

    if(!fresh)
    {
      failure = "NO VALID CONTROLLER STATUS";

      /* The controller may be in Sleep or may have missed the first '?'
       * because its UART was not ready yet. Send an explicit status poll
       * every STARTUP_WAKE_TIMEOUT_TICKS until a status report arrives. */
      if((u32)(OS_GetTime() - wakeRetryAt) >= STARTUP_WAKE_TIMEOUT_TICKS)
      {
        (void)GrblComm_SendRealtime((uint8_t)'?');
        wakeRetryAt = OS_GetTime();
      }
      continue;
    }

    state = parseAckMachineState();

    if(strcmp(state, "Hold") == 0)
    {
      failure = "CONTROLLER HOLD - RESUME FAILED";
      if(!GrblComm_IsBusy()
         && (holdRetryAt == 0U
             || (u32)(OS_GetTime() - holdRetryAt) >= STARTUP_RETRY_INTERVAL_TICKS))
      {
        if(GrblComm_SendRealtime((uint8_t)'~'))
          holdRetryAt = OS_GetTime();
      }
    }
    else if(strcmp(state, "Alarm") == 0)
    {
      failure = "CONTROLLER ALARM - UNLOCK FAILED";
      if(!GrblComm_IsBusy()
         && (unlockRetryAt == 0U
             || (u32)(OS_GetTime() - unlockRetryAt) >= STARTUP_RETRY_INTERVAL_TICKS))
      {
        if(GrblComm_QueueFormatted("$X\n"))
          unlockRetryAt = OS_GetTime();
      }
    }
    else if(strcmp(state, "Door") == 0)
    {
      failure = "CONTROLLER DOOR - UNLOCK FAILED";
      if(!GrblComm_IsBusy()
         && (unlockRetryAt == 0U
             || (u32)(OS_GetTime() - unlockRetryAt) >= STARTUP_RETRY_INTERVAL_TICKS))
      {
        if(GrblComm_QueueFormatted("$X\n"))
          unlockRetryAt = OS_GetTime();
      }
    }
    else if(strcmp(state, "Sleep") == 0)
    {
      failure = "CONTROLLER SLEEP - WAKE FAILED";
      if((u32)(OS_GetTime() - wakeRetryAt) >= STARTUP_RETRY_INTERVAL_TICKS)
      {
        (void)GrblComm_SendRealtime((uint8_t)'?');
        wakeRetryAt = OS_GetTime();
      }
    }
    else if(strcmp(state, "Idle") == 0)
    {
      if(startupControllerReady() && elapsed >= 200U)
      {
        /* Request the richer FluidNC status report only once, and only if
         * the controller actually identified itself as FluidNC. Sending
         * $Report/Status=3 to a GRBL 1.1 controller produces an error:1
         * that adds noise to the very first response generation. */
        if(!statusReportLevelQueued
           && strcmp(parseAckControllerName(), "FluidNC") == 0
           && !GrblComm_IsBusy())
        {
          if(GrblComm_QueueFormatted("$Report/Status=3\n"))
            statusReportLevelQueued = true;
        }
        if(statusReportLevelQueued && GrblComm_IsBusy())
        {
          /* Let the optional status-level command drain before returning;
           * otherwise the first menuMain() iteration sees the queue busy. */
          loopProcess();
          continue;
        }
        startupDrawValidationInfo();
        infoMenu.cur = savedMenuCur;
        return;
      }
      failure = "IDLE - CONFIGURATION INCOMPLETE";
    }
    else
    {
      failure = "CONTROLLER NOT IDLE";
    }
  }

  /* Timeout: keep the diagnostic screen up, but keep polling so a temporary
   * communication loss does not require a TFT power cycle. The controller
   * may become available at any later moment. */
  {
    char lastFailure[40] = {0};
    char lastState[40]   = {0};
    u32 lastErrorUpdateAt = OS_GetTime();

    /* Force the initial paint of the diagnostic screen. */
    (void)startupShowFailureIfChanged(failure, lastFailure, sizeof(lastFailure),
                                      lastState, sizeof(lastState));

    for(;;)
    {
      loopProcess();

      if(startupControllerReady())
      {
        infoMenu.cur = savedMenuCur;
        return;
      }

      if((u32)(OS_GetTime() - wakeRetryAt) >= STARTUP_WAKE_TIMEOUT_TICKS)
      {
        (void)GrblComm_SendRealtime((uint8_t)'?');
        wakeRetryAt = OS_GetTime();
      }

      if((u32)(OS_GetTime() - lastErrorUpdateAt) >= STARTUP_ERROR_REFRESH_TICKS)
      {
        /* Repaint only when the failure text or LAST STATE actually changes.
         * A silent controller keeping the state at "---" would otherwise
         * cause the full-screen clear+redraw to flicker every 200 ms. */
        (void)startupShowFailureIfChanged(failure, lastFailure, sizeof(lastFailure),
                                          lastState, sizeof(lastState));
        lastErrorUpdateAt = OS_GetTime();
      }
    }
  }
}

/* Show the shared controller-settings warning once after boot settings
 * have been read. grblHAL additionally validates its four homing settings;
 * the $32 laser-mode check applies to both grblHAL and FluidNC. No setting
 * is ever modified by this diagnostic. */
static void startupShowGrblHalHomingWarning(void)
{
  const bool isGrblHal = strcmp(parseAckControllerName(), "grblHAL") == 0;
  int s22, s44, s45, s46;
  bool laserModeEnabled;
  char mismatches[5][40];
  u8 mismatchCount = 0U;
  u16 touchX, touchY;
  u8 savedMenuCur;
  void (*savedRedraw)(u8, u8);

  if(isGrblHal
     && parseAckGetGrblHalHomingSetting(22U, &s22)
     && parseAckGetGrblHalHomingSetting(44U, &s44)
     && parseAckGetGrblHalHomingSetting(45U, &s45)
     && parseAckGetGrblHalHomingSetting(46U, &s46))
  {
    /* Homing profile checks are specific to grblHAL. */
    if(s22 != 3)
      (void)snprintf(mismatches[mismatchCount++], sizeof(mismatches[0]),
                     "$22=%d (expected 3)", s22);
    if(s44 != 3)
      (void)snprintf(mismatches[mismatchCount++], sizeof(mismatches[0]),
                     "$44=%d (expected 3)", s44);
    if(s45 != 0)
      (void)snprintf(mismatches[mismatchCount++], sizeof(mismatches[0]),
                     "$45=%d (expected 0)", s45);
    if(s46 != 0)
      (void)snprintf(mismatches[mismatchCount++], sizeof(mismatches[0]),
                     "$46=%d (expected 0)", s46);
  }

  /* $32 is part of the shared boot-settings query for both controller
   * families. A disabled laser mode is a warning only, never a boot fault. */
  if(parseAckGetLaserMode(&laserModeEnabled) && !laserModeEnabled)
    (void)snprintf(mismatches[mismatchCount++], sizeof(mismatches[0]),
                   "$32=0 (expected 1)");

  if(mismatchCount == 0U)
    return;

  /* Reuse the existing boot diagnostic popup. Its full-width layout has
   * room for all four homing checks plus the optional $32 warning.
   * This is a modal screen: suppress the underlying scene touch callbacks
   * while it is visible, otherwise a tap intended to dismiss the warning can
   * also activate a MAIN/Material Test control underneath it. Preserve the
   * selected scene as an additional guard against accidental navigation. */
  savedMenuCur = infoMenu.cur;
  savedRedraw = TSC_ReDrawTouchItem;
  TSC_ReDrawTouchItem = startupTouchNoOp;
  GUI_Clear(BLACK);
  GUI_FillRectColor(30U, 35U, 450U, 285U, 0x18E3U);
  GUI_SetColor(0xFD20U);
  GUI_DrawRect(30U, 35U, 450U, 285U);
  GUI_FillRectColor(34U, 39U, 446U, 91U, 0xFC60U);
  GUI_SetColor(BLACK);
  GUI_SetBkColor(0xFC60U);
  GUI_DispString(94U, 57U, (u8 *)"CONTROLLER SETTINGS WARNING", 0);

  GUI_SetColor(WHITE);
  GUI_SetBkColor(0x18E3U);
  for(u8 i = 0U; i < mismatchCount; i++)
    GUI_DispString(72U, (u16)(108U + (u16)i * 25U),
                   (u8 *)mismatches[i], 0);
  GUI_SetColor(0xFFE0U);
  GUI_DispString(150U, 241U, (u8 *)"TAP TO CONTINUE", 0);

  /* Modal acknowledgement; keep the serial service alive while waiting. */
  while(!isPress())
    loopProcess();
  TS_Get_Coordinates(&touchX, &touchY);
  (void)touchX;
  (void)touchY;
  while(isPress())
    loopProcess();

  infoMenu.cur = savedMenuCur;
  TSC_ReDrawTouchItem = savedRedraw;
}

void Hardware_Config(void)
{
  bool statusBmpUpdateOk;

  Delay_init(72);
  NVIC_PriorityGroupConfig(NVIC_PriorityGroup_2);
  OS_TimerInit(9999,71);  // System clock timer, cycle 10ms
  XPT2046_Init();
  W25Qxx_Init();
  LCD_Init();
  LCD_DMA_Config();  //spi flash to fsmc lcd DMA channel configuration
  
  statusBmpUpdateOk = scanUpdates();

  if(readStoredPara() == false)
  {    
    TSC_Calibration();
    infoSettings.baudrate = 115200;
    infoSettings.jogXPositive = 1U;
    infoSettings.jogYPositive = 1U;
    infoSettings.jogZPositive = 0U;
    infoSettings.sdSerialLogEnabled = 0U;
    infoSettings.sdTestMatJobEnabled = 0U;
    (void)storePara();
  }
  /* Open the serial port and arm the command queue while the logo is
   * displayed. The queue does not drain until ControllerMonitor_Task()
   * brings infoHost.connected up on the first fresh status report, so this
   * does not race with the controller's own boot sequence. */
  USART1_Config(infoSettings.baudrate);
  GrblComm_Init();
  ControllerMonitor_Init();
  serialLogInit();
  parseAckResetAxisTravel();
  parseAckResetAxisFeedRates();

  LOGO_ReadDisplay();
  if(!statusBmpUpdateOk)
  {
    GUI_SetColor(WHITE);
    GUI_DispString(8, 8, (u8 *)"MAINPAGE/STATUS BMP LOAD FAILED", 0);
  }

  infoMenu.cur = 0;
  infoMenu.menu[infoMenu.cur] = menuMain;

  /* Block the touchscreen scene callbacks while the handshake is running.
   * A stray touch must not change infoMenu while startupConnectController()
   * is iterating loopProcess(). */
  {
    void (*savedRedraw)(u8, u8) = TSC_ReDrawTouchItem;
    const u32 logoStartedAt = OS_GetTime();
    TSC_ReDrawTouchItem = startupTouchNoOp;

    /* Keep the initial logo visible for a fixed five seconds while the
     * controller communication continues to be serviced in the background. */
    while((u32)(OS_GetTime() - logoStartedAt) < STARTUP_LOGO_DURATION_TICKS)
      loopProcess();

    startupConnectController();
    TSC_ReDrawTouchItem = savedRedraw;
  }
  startupShowGrblHalHomingWarning();
}


int main(void)
{	
  SCB->VTOR = FLASH_BASE|0x6000;

  Hardware_Config();
  
  for(;;)
  {
    (*infoMenu.menu[infoMenu.cur])();
  }
}
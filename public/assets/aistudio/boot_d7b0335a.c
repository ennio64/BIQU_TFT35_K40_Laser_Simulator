#include "boot.h"
#include "includes.h"

/* Counter of bytes written to SPI Flash during the last update. */
uint32_t g_spiFlashUsedBytes = 0;

/* BMP update progress is active only while scanUpdates() is loading assets. */
static bool bmpUpdateProgressActive = false;
static u16 bmpUpdateProgressStep = 0;
#define BMP_UPDATE_PROGRESS_TOTAL 214U

/* Focus scene backgrounds and controls. */
static const struct
{
    const char *name;
    u32 address;
} focusAssets[] = {
    /* FOCUS - GREEN */
    {"06_B_Green_GoToFocus", KF_FOCUS_GREEN_GO_TO_FOCUS_ADDR},
    {"06_B_Green_Lens1", KF_FOCUS_GREEN_LENS_1_ADDR},
    {"06_B_Green_Lens2", KF_FOCUS_GREEN_LENS_2_ADDR},
    {"06_B_Green_Lens3", KF_FOCUS_GREEN_LENS_3_ADDR},
    {"06_B_Green_LensSetup", KF_FOCUS_GREEN_LENS_SETUP_ADDR},
    {"06_B_Green_Thickness", KF_FOCUS_GREEN_THICKNESS_ADDR},

    /* FOCUS - GREY */
    {"06_B_Grey_GoToFocus", KF_FOCUS_GREY_GO_TO_FOCUS_ADDR},
    {"06_B_Grey_Lens1", KF_FOCUS_GREY_LENS_1_ADDR},
    {"06_B_Grey_Lens2", KF_FOCUS_GREY_LENS_2_ADDR},
    {"06_B_Grey_Lens3", KF_FOCUS_GREY_LENS_3_ADDR},
    {"06_B_Grey_LensSetup", KF_FOCUS_GREY_LENS_SETUP_ADDR},
    {"06_B_Grey_Thickness", KF_FOCUS_GREY_THICKNESS_ADDR},

    /* FOCUS - ORANGE */
    {"06_B_Orange_GoToFocus", KF_FOCUS_ORANGE_GO_TO_FOCUS_ADDR},
    {"06_B_Orange_Lens1", KF_FOCUS_ORANGE_LENS_1_ADDR},
    {"06_B_Orange_Lens2", KF_FOCUS_ORANGE_LENS_2_ADDR},
    {"06_B_Orange_Lens3", KF_FOCUS_ORANGE_LENS_3_ADDR},
    {"06_B_Orange_LensSetup", KF_FOCUS_ORANGE_LENS_SETUP_ADDR},
    {"06_B_Orange_Thickness", KF_FOCUS_ORANGE_THICKNESS_ADDR},

    /* LENSSETUP - ORANGE */
    {"07_B_Orange_Lens1", KF_LENSSETUP_ORANGE_LENS_1_ADDR},
    {"07_B_Orange_Lens2", KF_LENSSETUP_ORANGE_LENS_2_ADDR},
    {"07_B_Orange_Lens3", KF_LENSSETUP_ORANGE_LENS_3_ADDR},
    {"07_B_Orange_Set0Focus", KF_LENSSETUP_ORANGE_SET_0_FOCUS_ADDR},
    {"07_B_Orange_Step001", KF_LENSSETUP_ORANGE_STEP_0_01_ADDR},
    {"07_B_Orange_Step01", KF_LENSSETUP_ORANGE_STEP_0_1_ADDR},
    {"07_B_Orange_Step1mm", KF_LENSSETUP_ORANGE_STEP_1MM_ADDR},
    {"07_B_Orange_ZDown", KF_LENSSETUP_ORANGE_Z_DOWN_ADDR},
    {"07_B_Orange_ZUp", KF_LENSSETUP_ORANGE_Z_UP_ADDR},

    /* LENSSETUP - GREEN */
    {"07_B_Green_Lens1", KF_LENSSETUP_GREEN_LENS_1_ADDR},
    {"07_B_Green_Lens2", KF_LENSSETUP_GREEN_LENS_2_ADDR},
    {"07_B_Green_Lens3", KF_LENSSETUP_GREEN_LENS_3_ADDR},
    {"07_B_Green_Set0Focus", KF_LENSSETUP_GREEN_SET_0_FOCUS_ADDR},
    {"07_B_Green_Step001", KF_LENSSETUP_GREEN_STEP_0_01_ADDR},
    {"07_B_Green_Step01", KF_LENSSETUP_GREEN_STEP_0_1_ADDR},
    {"07_B_Green_Step1mm", KF_LENSSETUP_GREEN_STEP_1MM_ADDR},
    {"07_B_Green_ZDown", KF_LENSSETUP_GREEN_Z_DOWN_ADDR},
    {"07_B_Green_ZUp", KF_LENSSETUP_GREEN_Z_UP_ADDR},

    /* THICKNESS - GREEN */
    {"08_B_Green_Minus", KF_THICKNESS_GREEN_MINUS_ADDR},
    {"08_B_Green_Plus", KF_THICKNESS_GREEN_PLUS_ADDR},
    {"08_B_Green_Save", KF_THICKNESS_GREEN_SAVE_ADDR},
    {"08_B_Green_Step01", KF_THICKNESS_GREEN_STEP_0_1_ADDR},
    {"08_B_Green_Step1mm", KF_THICKNESS_GREEN_STEP_1MM_ADDR},

    /* THICKNESS - ORANGE */
    {"08_B_Orange_Minus", KF_THICKNESS_ORANGE_MINUS_ADDR},
    {"08_B_Orange_Plus", KF_THICKNESS_ORANGE_PLUS_ADDR},
    {"08_B_Orange_Save", KF_THICKNESS_ORANGE_SAVE_ADDR},
    {"08_B_Orange_Step01", KF_THICKNESS_ORANGE_STEP_0_1_ADDR},
    {"08_B_Orange_Step1mm", KF_THICKNESS_ORANGE_STEP_1MM_ADDR},

    /* THICKNESS / LENSSETUP - GREY */
    {"08_B_Grey_Save", KF_THICKNESS_GREY_SAVE_ADDR},
    {"07_B_Grey_ZUp", KF_LENSSETUP_GREY_Z_UP_ADDR},
    {"07_B_Grey_ZDown", KF_LENSSETUP_GREY_Z_DOWN_ADDR},
    {"07_B_Grey_Set0Focus", KF_LENSSETUP_GREY_SET_0_FOCUS_ADDR}
};


/* Shared and scene-specific components replacing the full-screen scene BMPs. */
static const struct
{
    const char *name;
    u32 address;
} sceneAssets[] = {
    {"00_P_BottomBar", C_BOTTOM_BAR_ADDR},
    {"00_P_CoordinatesBox", C_COORDINATES_BOX_ADDR},
    {"00_P_MainLogoBox", C_MAIN_LOGO_BOX_ADDR},
    {"00_P_TopBar", C_TOP_BAR_ADDR},
    {"00_B_AirExhaust", M_BTN_AIR_EXHAUST_ADDR},
    {"00_B_Focus", M_BTN_FOCUS_ADDR},
    {"00_B_Home", M_BTN_HOME_ADDR},
    {"00_B_Jog", M_BTN_JOG_ADDR},
    {"00_B_Origin", M_BTN_ORIGIN_ADDR},
    {"00_B_Stop", M_BTN_STOP_ADDR},
    {"00_B_TestLaser", M_BTN_TEST_LASER_ADDR},
    /* MAIN 2 overlay icons (all standardized to 114x60). */
    {"00_B_TestMat", MAIN2_BTN_MATERIAL_TEST_ADDR},
    {"00_B_JOB", MAIN2_BTN_JOB_ADDR},
    {"00_B_CABIN_LIGHT_OFF", MAIN2_BTN_CABIN_LIGHT_OFF_ADDR},
    {"00_B_CABIN_LIGHT_ON", MAIN2_BTN_CABIN_LIGHT_ON_ADDR},
    {"00_B_HOLD_YELLOW", MAIN2_BTN_HOLD_ADDR},
    {"00_B_CYCLE_START_GREEN", MAIN2_BTN_CYCLE_START_ADDR},
    {"00_B_UNLOCK_GREEN", MAIN2_BTN_UNLOCK_GREEN_ADDR},
    {"00_B_LOCK_RED", MAIN2_BTN_LOCK_RED_ADDR},
    {"00_B_LOCK_YELLOW", MAIN2_BTN_LOCK_YELLOW_ADDR},
    {"04_T_Title", S_AIR_TITLE_ADDR},
    {"06_P_MaterialPanel", S_FOCUS_MATERIAL_PANEL_ADDR},
    {"06_T_Title", S_FOCUS_TITLE_ADDR},
    {"06_P_ZeroPanel", S_FOCUS_ZERO_PANEL_ADDR},
    {"06_P_ZPosPanel", S_FOCUS_ZPOS_PANEL_ADDR},
    {"09_B_Cut", MT_CUT_BUTTON_ADDR},
    {"09_B_Engrave", MT_ENGRAVE_BUTTON_ADDR},
    {"09_B_Frame", MT_FRAME_BUTTON_ADDR},
    {"09_B_Framing", MT_FRAMING_BUTTON_ADDR},
    {"09_B_StartJob", MT_START_BUTTON_ADDR},
    {"09_P_INFO", MT_INFO_PANEL_ADDR},
    {"09_P_ERROR", MT_ERROR_PANEL_ADDR},
    {"09_P_CONFIRM", MT_CONFIRM_PANEL_ADDR},
    {"09_P_WARNING", MT_WARNING_PANEL_ADDR},
    {"09_P_MaterialTestMonitor", MT_MONITOR_PANEL_ADDR},
    {"09_B_MonitorHold", MT_MONITOR_HOLD_ADDR},
    {"09_B_MonitorCycleStart", MT_MONITOR_CYCLE_START_ADDR},
    {"09_P_TestMatParam", MP_TESTMAT_PARAM_ADDR},
    {"09_P_DefaultTestMatParams", MP_DEFAULTS_ADDR},
    {"09_P_Tastierino", MP_KEYPAD_ADDR},
    {"09_B_Matrix_3x3", MP_MATRIX_3X3_ADDR},
    {"09_B_Matrix_5x5", MP_MATRIX_5X5_ADDR},
    {"09_B_Matrix_7x7", MP_MATRIX_7X7_ADDR},
    {"09_B_Matrix_3x3_Sel", MP_MATRIX_3X3_SELECTED_ADDR},
    {"09_B_Matrix_5x5_Sel", MP_MATRIX_5X5_SELECTED_ADDR},
    {"09_B_Matrix_7x7_Sel", MP_MATRIX_7X7_SELECTED_ADDR},
    {"09_B_Back", MP_BACK_NORMAL_ADDR},
    {"09_B_Back_Yellow", MP_BACK_PRESSED_ADDR},
    {"09_I_Speed", MT_SPEED_LABEL_ADDR},
    {"09_I_Power", MT_POWER_LABEL_ADDR},
    {"09_T_Title", MT_TITLE_ADDR},
    {"01_T_Title", S_HOME_TITLE_ADDR},
    {"01_B_ZeroX", S_HOME_X_ADDR},
    {"01_B_ZeroXY", S_HOME_XY_ADDR},
    {"01_B_ZeroY", S_HOME_Y_ADDR},
    {"01_B_ZeroZ", S_HOME_Z_ADDR},
    {"02_T_Title", S_JOG_TITLE_ADDR},
    {"02_I_XminusLabel", S_JOG_X_MINUS_ADDR},
    {"02_I_XplusLabel", S_JOG_X_PLUS_ADDR},
    {"02_I_YminusLabel", S_JOG_Y_MINUS_ADDR},
    {"02_I_YplusLabel", S_JOG_Y_PLUS_ADDR},
    {"02_I_ZminusLabel", S_JOG_Z_MINUS_ADDR},
    {"02_I_ZplusLabel", S_JOG_Z_PLUS_ADDR},
    {"02_P_StepPanel", S_JOG_STEP_PANEL_ADDR},
    {"07_P_StepPanel", S_LENSETUP_STEP_PANEL_ADDR},
    {"07_T_Title", S_LENSETUP_TITLE_ADDR},
    {"07_P_ZPosPanel", S_LENSETUP_ZPOS_PANEL_ADDR},
    {"03_T_Title", S_ORIGIN_TITLE_ADDR},
    {"03_B_ZeroX", S_ORIGIN_ZERO_X_ADDR},
    {"03_B_ZeroXY", S_ORIGIN_ZERO_XY_ADDR},
    {"03_B_ZeroY", S_ORIGIN_ZERO_Y_ADDR},
    {"03_B_ZeroZ", S_ORIGIN_ZERO_Z_ADDR},
    {"05_I_Duration", S_TESTLASER_DURATA_ADDR},
    {"05_I_Power", S_TESTLASER_POTENZA_ADDR},
    {"05_T_Title", S_TESTLASER_TITLE_ADDR},
    {"08_P_MaterialPanel", S_THICKNESS_MATERIAL_PANEL_ADDR},
    {"08_T_Title", S_THICKNESS_TITLE_ADDR},
    {"10_B_Abort", JOB_B_ABORT_ADDR},
    {"10_B_AbortModalRed", JOB_B_ABORT_MODAL_RED_ADDR},
    {"10_B_BackBar", JOB_B_BACK_BAR_ADDR},
    {"10_B_CancelRed", JOB_B_CANCEL_RED_ADDR},
    {"10_B_ExecuteGreen", JOB_B_EXECUTE_GREEN_ADDR},
    {"10_B_FileList", JOB_B_FILE_LIST_ADDR},
    {"10_B_Main", JOB_B_MAIN_ADDR},
    {"10_B_Next", JOB_B_NEXT_ADDR},
    {"10_B_NextDis", JOB_B_NEXT_DIS_ADDR},
    {"10_B_NoBlue", JOB_B_NO_BLUE_ADDR},
    {"10_B_Pause", JOB_B_PAUSE_ADDR},
    {"10_B_Prev", JOB_B_PREV_ADDR},
    {"10_B_PrevDis", JOB_B_PREV_DIS_ADDR},
    {"10_B_PreviewBack", JOB_B_PREVIEW_BACK_ADDR},
    {"10_B_PreviewFrame", JOB_B_PREVIEW_FRAME_ADDR},
    {"10_B_PreviewFraming", JOB_B_PREVIEW_FRAMING_ADDR},
    {"10_B_PreviewStart", JOB_B_PREVIEW_START_ADDR},
    {"10_B_PreviewStartDis", JOB_B_PREVIEW_START_DIS_ADDR},
    {"10_B_Resume", JOB_B_RESUME_ADDR},
    {"10_B_RowItem", JOB_B_ROW_ITEM_ADDR},
    {"10_B_Up", JOB_B_UP_ADDR},
    {"10_B_UpDis", JOB_B_UP_DIS_ADDR},
    {"10_I_Folder", JOB_I_FOLDER_ADDR},
    {"10_I_GcodeFile", JOB_I_GCODE_FILE_ADDR},
    {"10_P_AbortJob", JOB_P_ABORT_JOB_ADDR},
    {"10_P_Browser", JOB_P_BROWSER_ADDR},
    {"10_P_ConfirmJob", JOB_P_CONFIRM_JOB_ADDR},
    {"10_P_JobMonitor", JOB_P_JOB_MONITOR_ADDR},
    {"10_P_Preview", JOB_P_PREVIEW_ADDR},
    {"10_P_ResultErr", JOB_P_RESULT_ERR_ADDR},
    {"10_P_ResultOk", JOB_P_RESULT_OK_ADDR},
};

/* K40 JOG page: dynamic controls only. */
static const struct
{
    const char *names[3];
    u32 address;
} jogTiles[] = {
    {{"02_B_Step001_OFF", NULL, NULL}, JOG_ADDR_BUTTON_STEP_001},
    {{"02_B_Step001_ON", NULL, NULL}, JOG_ADDR_BUTTON_STEP_001_SELECTED},
    {{"02_B_Step01_OFF", NULL, NULL}, JOG_ADDR_BUTTON_STEP_01},
    {{"02_B_Step01_ON", NULL, NULL}, JOG_ADDR_BUTTON_STEP_01_SELECTED},
    {{"02_B_Step1_OFF", NULL, NULL}, JOG_ADDR_BUTTON_STEP_1},
    {{"02_B_Step1_ON", NULL, NULL}, JOG_ADDR_BUTTON_STEP_1_SELECTED},
    {{"02_B_Continuous_OFF", NULL, NULL}, JOG_ADDR_BUTTON_CONTINUOUS_OFF},
    {{"02_B_Continuous_ON", NULL, NULL}, JOG_ADDR_BUTTON_CONTINUOUS_ON},
    {{"02_B_ExitBlue", NULL, NULL}, JOG_ADDR_BUTTON_EXIT_BLUE},
    {{"02_B_ExitYellow", NULL, NULL}, JOG_ADDR_BUTTON_EXIT_YELLOW}
};

/* Dedicated OFF/ON bitmap pairs for the six JOG direction arrows. */
static const struct
{
    const char *name;
    u32 address;
} jogArrowAssets[] = {
    {"02_B_Xminus_OFF", JOG_ADDR_XMINUS_OFF},
    {"02_B_Xminus_ON",  JOG_ADDR_XMINUS_ON},
    {"02_B_Xplus_OFF",  JOG_ADDR_XPLUS_OFF},
    {"02_B_Xplus_ON",   JOG_ADDR_XPLUS_ON},
    {"02_B_Yminus_OFF", JOG_ADDR_YMINUS_OFF},
    {"02_B_Yminus_ON",  JOG_ADDR_YMINUS_ON},
    {"02_B_Yplus_OFF",  JOG_ADDR_YPLUS_OFF},
    {"02_B_Yplus_ON",   JOG_ADDR_YPLUS_ON},
    {"02_B_Zminus_OFF", JOG_ADDR_ZMINUS_OFF},
    {"02_B_Zminus_ON",  JOG_ADDR_ZMINUS_ON},
    {"02_B_Zplus_OFF",  JOG_ADDR_ZPLUS_OFF},
    {"02_B_Zplus_ON",   JOG_ADDR_ZPLUS_ON}
};


static bool updateDirectoryHasFiles(const char *path)
{
    DIR dir;
    FILINFO info;
    bool found = false;

    if (f_opendir(&dir, path) != FR_OK)
        return false;

    for (;;)
    {
        if (f_readdir(&dir, &info) != FR_OK)
            break;

        if (info.fname[0] == '\0')
            break;

        if ((info.fattrib & AM_DIR) == 0)
        {
            found = true;
            break;
        }
    }

    f_closedir(&dir);
    return found;
}

u8 scanUpdateFile(void)
{
    u8 result = 0;

    if (updateDirectoryHasFiles(BMP_ROOT_DIR))
        result |= BMP;

    if (updateDirectoryHasFiles(FONT_ROOT_DIR))
        result |= FONT;

    return result;
}


bool bmpDecode(char *bmp, u32 addr)
{
    FIL bmpFile;
    char magic[2];

    int w, h;
    short planes, bitCount;

    u32 offset, dibSize, compression;
    u32 rowStride, outputBytes, eraseBytes, bytesWritten = 0;

    u8 bytesPerPixel;
    u8 buf[256];
    u8 lcdcolor[4];

    u16 bufferedBytes = 0;
    UINT mybr;

    u32 masks[3];

    const u32 expectedMasks[3] = {
        0x00FF0000,
        0x0000FF00,
        0x000000FF
    };

    GUI_COLOR pix;

    if (bmpUpdateProgressActive)
    {
        const char *displayName = bmp;
        const char *cursor = bmp;

        while (*cursor != '\0')
        {
            if (*cursor == '/' || *cursor == '\\')
                displayName = cursor + 1;
            cursor++;
        }

        bmpUpdateProgressStep++;
        GUI_Clear(BLACK);
        GUI_DispString(20, 30, (u8 *)"Updating bitmap assets", 0);
        GUI_DispString(20, 75, (u8 *)displayName, 0);
        GUI_DispString(20, 120, (u8 *)"Progress:", 0);
        GUI_DispDec(110, 120,
                    (u32)bmpUpdateProgressStep * 100U /
                    BMP_UPDATE_PROGRESS_TOTAL,
                    3, 1, RIGHT);
        GUI_DispString(145, 120, (u8 *)"%", 0);
    }

    if (f_open(&bmpFile, bmp, FA_OPEN_EXISTING | FA_READ) != FR_OK)
        return false;

    if (f_read(&bmpFile, magic, sizeof(magic), &mybr) != FR_OK
        || mybr != sizeof(magic)
        || memcmp(magic, "BM", sizeof(magic)) != 0)
        goto bmp_decode_fail;

    if (f_lseek(&bmpFile, 10) != FR_OK
        || f_read(&bmpFile, &offset, sizeof(offset), &mybr) != FR_OK
        || mybr != sizeof(offset)
        || f_lseek(&bmpFile, 14) != FR_OK
        || f_read(&bmpFile, &dibSize, sizeof(dibSize), &mybr) != FR_OK
        || mybr != sizeof(dibSize)
        || f_lseek(&bmpFile, 18) != FR_OK
        || f_read(&bmpFile, &w, sizeof(w), &mybr) != FR_OK
        || mybr != sizeof(w)
        || f_read(&bmpFile, &h, sizeof(h), &mybr) != FR_OK
        || mybr != sizeof(h)
        || f_lseek(&bmpFile, 26) != FR_OK
        || f_read(&bmpFile, &planes, sizeof(planes), &mybr) != FR_OK
        || mybr != sizeof(planes)
        || f_read(&bmpFile, &bitCount, sizeof(bitCount), &mybr) != FR_OK
        || mybr != sizeof(bitCount)
        || f_read(&bmpFile, &compression, sizeof(compression), &mybr) != FR_OK
        || mybr != sizeof(compression))
        goto bmp_decode_fail;

    if (dibSize < 40
        || offset < 14 + dibSize
        || planes != 1
        || w <= 0 || h <= 0
        || w > LCD_WIDTH || h > LCD_HEIGHT
        || (bitCount != 24 && bitCount != 32)
        || (bitCount == 24 && compression != 0)
        || (bitCount == 32 && compression != 0 && compression != 3))
        goto bmp_decode_fail;

    if (compression == 3)
    {
        if (f_lseek(&bmpFile, 54) != FR_OK
            || f_read(&bmpFile, masks, sizeof(masks), &mybr) != FR_OK
            || mybr != sizeof(masks)
            || memcmp(masks, expectedMasks, sizeof(masks)) != 0)
            goto bmp_decode_fail;
    }

    bytesPerPixel = (u8)(bitCount / 8);

    rowStride = ((u32)w * bytesPerPixel + 3U) & ~3U;
    outputBytes = (u32)w * (u32)h * 2U;
    eraseBytes = ((outputBytes + 4095U) / 4096U) * 4096U;

    /* Refuse any image whose sector erase/write would exceed W25Q64. */
    if (addr >= SPI_FLASH_CAPACITY_BYTES
        || eraseBytes > SPI_FLASH_CAPACITY_BYTES - addr)
        goto bmp_decode_fail;

    if ((u32)offset + rowStride * (u32)h > f_size(&bmpFile))
        goto bmp_decode_fail;

    /* Erase all sectors required by the decoded RGB565 image. */
    for (u32 sector = 0;
         sector < (outputBytes + 4095U) / 4096U;
         sector++)
    {
        if (!W25Qxx_EraseSector(addr + sector * 4096U))
            goto bmp_decode_fail;
    }

    for (int j = 0; j < h; j++)
    {
        if (f_lseek(&bmpFile,
                    offset + (u32)(h - j - 1) * rowStride) != FR_OK)
            goto bmp_decode_fail;

        for (int i = 0; i < w; i++)
        {
            if (f_read(&bmpFile, (char *)lcdcolor,
                       bytesPerPixel, &mybr) != FR_OK
                || mybr != bytesPerPixel)
                goto bmp_decode_fail;

            pix.RGB.r = lcdcolor[2] >> 3;
            pix.RGB.g = lcdcolor[1] >> 2;
            pix.RGB.b = lcdcolor[0] >> 3;

            buf[bufferedBytes++] = (u8)(pix.color >> 8);
            buf[bufferedBytes++] = (u8)(pix.color & 0xFF);

            if (bufferedBytes == sizeof(buf))
            {
                if (!W25Qxx_WritePage(buf, addr + bytesWritten,
                                      sizeof(buf)))
                    goto bmp_decode_fail;

                bytesWritten += sizeof(buf);
                bufferedBytes = 0;
            }
        }
    }

    if (bufferedBytes > 0)
    {
        if (!W25Qxx_WritePage(buf, addr + bytesWritten, bufferedBytes))
            goto bmp_decode_fail;
        bytesWritten += bufferedBytes;
    }

    if (f_close(&bmpFile) != FR_OK || bytesWritten != outputBytes)
        return false;

    g_spiFlashUsedBytes += bytesWritten;

    return true;

bmp_decode_fail:
    f_close(&bmpFile);
    return false;
}


static bool bmpDecodeCandidateList(
    const char * const names[],
    u8 count,
    u32 addr)
{
    char nowBmp[64];

    for (u8 i = 0; i < count; i++)
    {
        if (names[i] == NULL || names[i][0] == '\0')
            continue;

        my_sprintf(nowBmp, BMP_ROOT_DIR"/%s.bmp", names[i]);

        if (bmpDecode(nowBmp, addr))
            return true;
    }

    return false;
}


static bool updateBmpAssets(void)
{
    char nowBmp[64];
    bool statusBmpOk = true;

    GUI_Clear(BLACK);
    GUI_DispString(100, 5, (u8 *)"Bitmap Updating...!", 0);

    if (bmpDecode(BMP_ROOT_DIR"/K40Logo.bmp", LOGO_ADDR))
    {
        LOGO_ReadDisplay();
    }

    GUI_Clear(BLACK);

    /* Load Focus state controls; the Focus scene backdrops are drawn in code. */
    for (u8 i = 0; i < aCount(focusAssets); i++)
    {
        my_sprintf(nowBmp, BMP_ROOT_DIR"/%s.bmp", focusAssets[i].name);

        if (!bmpDecode(nowBmp, focusAssets[i].address))
            statusBmpOk = false;
    }

    /* Load shared and scene-specific static components. */
    for (u8 i = 0; i < aCount(sceneAssets); i++)
    {
        my_sprintf(nowBmp, BMP_ROOT_DIR"/%s.bmp", sceneAssets[i].name);
        if (!bmpDecode(nowBmp, sceneAssets[i].address))
            statusBmpOk = false;
    }

    /* AIR / EXHAUST state-dependent controls. */
    static const struct
    {
        const char *name;
        u32 address;
    } airFumeTiles[] = {
        {"04_B_AirAssist_OFF", AIRFUME_AIR_OFF_ADDR},
        {"04_B_AirAssist_ON", AIRFUME_AIR_ON_ADDR},
        {"04_B_Exhaust_OFF", AIRFUME_EXHAUST_OFF_ADDR},
        {"04_B_Exhaust_ON", AIRFUME_EXHAUST_ON_ADDR},
        {"04_B_Stop_OFF", AIRFUME_STOP_OFF_ADDR},
        {"04_B_Stop_ON", AIRFUME_STOP_ON_ADDR}
    };

    for (u8 i = 0; i < aCount(airFumeTiles); i++)
    {
        my_sprintf(nowBmp, BMP_ROOT_DIR"/%s.bmp", airFumeTiles[i].name);

        if (!bmpDecode(nowBmp, airFumeTiles[i].address))
            statusBmpOk = false;
    }

    /* TEST LASER selectable state graphics. */
    static const struct
    {
        const char *name;
        u32 address;
    } testLaserTiles[] = {
        {"05_B_Power05_OFF", TESTLASER_POWER_5_OFF_ADDR},
        {"05_B_Power05_ON", TESTLASER_POWER_5_ON_ADDR},
        {"05_B_Power10_OFF", TESTLASER_POWER_10_OFF_ADDR},
        {"05_B_Power10_ON", TESTLASER_POWER_10_ON_ADDR},
        {"05_B_Power15_OFF", TESTLASER_POWER_15_OFF_ADDR},
        {"05_B_Power15_ON", TESTLASER_POWER_15_ON_ADDR},
        {"05_B_Time01s_OFF", TESTLASER_TIME_01_OFF_ADDR},
        {"05_B_Time01s_ON", TESTLASER_TIME_01_ON_ADDR},
        {"05_B_Time05s_OFF", TESTLASER_TIME_05_OFF_ADDR},
        {"05_B_Time05s_ON", TESTLASER_TIME_05_ON_ADDR},
        {"05_B_Time10s_OFF", TESTLASER_TIME_10_OFF_ADDR},
        {"05_B_Time10s_ON", TESTLASER_TIME_10_ON_ADDR},
        {"05_B_Fire_OFF", TESTLASER_FIRE_OFF_ADDR},
        {"05_B_Fire_ON", TESTLASER_FIRE_ON_ADDR},
        {"05_B_Fire_RED", TESTLASER_FIRE_RED_ADDR}
    };

    for (u8 i = 0; i < aCount(testLaserTiles); i++)
    {
        my_sprintf(nowBmp, BMP_ROOT_DIR"/%s.bmp", testLaserTiles[i].name);

        if (!bmpDecode(nowBmp, testLaserTiles[i].address))
            statusBmpOk = false;
    }

    static const char *connectionTiles[2] = {
        "00_I_StatConnON",
        "00_I_StatConnOFF"
    };

    static const char *barTiles[9] = {
        "00_I_StatIdle",
        "00_I_StatRun",
        "00_I_StatJog",
        "00_I_StatHold",
        "00_I_StatAlarm",
        "00_I_StatDoor",
        "00_I_StatHoming",
        "00_I_StatCheck",
        "00_I_StatSleep"
    };

    for (u8 i = 0; i < aCount(connectionTiles); i++)
    {
        my_sprintf(nowBmp, BMP_ROOT_DIR"/%s.bmp", connectionTiles[i]);

        if (!bmpDecode(nowBmp, MAINPAGE_CONN_ADDR(i)))
            statusBmpOk = false;
    }

    for (u8 i = 0; i < aCount(barTiles); i++)
    {
        my_sprintf(nowBmp, BMP_ROOT_DIR"/%s.bmp", barTiles[i]);

        if (!bmpDecode(nowBmp, MAINPAGE_BAR_ADDR(i)))
            statusBmpOk = false;
    }

    /* Load JOG dynamic controls. */
    for (u8 i = 0; i < aCount(jogTiles); i++)
    {
        if (!bmpDecodeCandidateList(jogTiles[i].names,
                                    aCount(jogTiles[i].names),
                                    jogTiles[i].address))
        {
            statusBmpOk = false;
        }
    }

    /* Load only the 02-prefixed JOG arrows; 07-prefixed Lens Setup assets
     * are intentionally not referenced by this scene.
     */
    for (u8 i = 0; i < aCount(jogArrowAssets); i++)
    {
        my_sprintf(nowBmp, BMP_ROOT_DIR"/%s.bmp", jogArrowAssets[i].name);
        if (!bmpDecode(nowBmp, jogArrowAssets[i].address))
            statusBmpOk = false;
    }

    /* Shared position labels used by MAIN and JOG. */
    static const struct
    {
        const char *name;
        u32 address;
    } positionLabels[] = {
        {"00_I_MPos", K40_LABEL_MPOS_ADDR},
        {"00_I_WPos", K40_LABEL_WPOS_ADDR}
    };

    for (u8 i = 0; i < aCount(positionLabels); i++)
    {
        my_sprintf(nowBmp, BMP_ROOT_DIR"/%s.bmp", positionLabels[i].name);
        if (!bmpDecode(nowBmp, positionLabels[i].address))
            statusBmpOk = false;
    }

    return statusBmpOk;
}


/*
 * BYTE font allocation in the current Flash map.
 * Scene backgrounds no longer occupy the 0x202000 region. The two
 * 4 KB sectors beginning at BYTE_ADDR remain reserved for the BYTE font.
 */
#define BYTE_FONT_REGION_SIZE 0x2000UL

static bool updateFont(const char *font, u32 addr)
{
    UINT bytesRead = 0;
    u32 offset = 0;
    FSIZE_t fileSize;
    u32 fontSize;
    u32 progress;
    u8 *tempbuf;
    u8 verifybuf[256];
    FIL file;
    FRESULT result;

    /* BYTE font must stay inside its original reserved Flash allocation. */
    if (addr != BYTE_ADDR)
        return false;
#ifdef WORD_ADDR
    if (WORD_ADDR <= BYTE_ADDR)
        return false;
#endif

    tempbuf = malloc(4096);
    if (tempbuf == NULL)
        return false;

    if (f_open(&file, font, FA_OPEN_EXISTING | FA_READ) != FR_OK)
    {
        free(tempbuf);
        return false;
    }

    fileSize = f_size(&file);
    if (fileSize == 0 || fileSize > (FSIZE_t)BYTE_FONT_REGION_SIZE)
        goto font_update_exit;

    fontSize = (u32)fileSize;

    GUI_Clear(BLACK);
    GUI_DispString(20, 30, (u8 *)"Updating font", 0);
    GUI_DispString(20, 70, (u8 *)font, 0);
    GUI_DispString(20, 120, (u8 *)"Progress:", 0);

    while (offset < fontSize)
    {
        u32 chunkSize;
        u32 verifyOffset;

        result = f_read(&file, tempbuf, 4096, &bytesRead);
        if (result != FR_OK || bytesRead == 0)
            goto font_update_exit;

        chunkSize = (u32)bytesRead;

        /* Erase exactly the sector containing this chunk. */
        if (!W25Qxx_EraseSector(addr + offset)
            || !W25Qxx_WriteBuffer(tempbuf, addr + offset,
                                   (u16)bytesRead))
            goto font_update_exit;

        /* Read back in small pieces to verify the SPI Flash programming. */
        for (verifyOffset = 0; verifyOffset < chunkSize;
             verifyOffset += sizeof(verifybuf))
        {
            u32 remaining = chunkSize - verifyOffset;
            u16 verifySize = (u16)(remaining > sizeof(verifybuf)
                                    ? sizeof(verifybuf) : remaining);

            if (!W25Qxx_ReadBuffer(verifybuf,
                                   addr + offset + verifyOffset,
                                   verifySize))
                goto font_update_exit;

            if (memcmp(verifybuf, tempbuf + verifyOffset,
                       verifySize) != 0)
                goto font_update_exit;
        }

        offset += chunkSize;
        progress = offset * 100U / fontSize;
        GUI_DispDec(110, 120, progress, 3, 1, RIGHT);
        GUI_DispString(145, 120, (u8 *)"%", 0);
    }

    if (offset == fontSize && f_close(&file) == FR_OK)
    {
        g_spiFlashUsedBytes += offset;
        free(tempbuf);
        return true;
    }

    free(tempbuf);
    return false;

font_update_exit:
    f_close(&file);
    free(tempbuf);
    return false;
}


bool scanUpdates(void)
{
    bool updateOk = true;
    bool updateFound = false;
    u8 result;

    g_spiFlashUsedBytes = 0;
    bmpUpdateProgressActive = false;
    bmpUpdateProgressStep = 0;

    /* No SD card is a normal condition: continue the ordinary startup. */
    if (!mountSDCard())
        return true;

    result = scanUpdateFile();

    if (result & BMP)
    {
        updateFound = true;
        bmpUpdateProgressActive = true;
        updateOk = updateBmpAssets() && updateOk;
        bmpUpdateProgressActive = false;
    }

    if (result & FONT)
    {
        updateFound = true;
        if (!updateFont(FONT_ROOT_DIR"/byte.fon", BYTE_ADDR))
            updateOk = false;
    }

    if (updateFound)
    {
        GUI_Clear(BLACK);

        if (updateOk)
        {
            GUI_DispString(80, 110, (u8 *)"UPDATE COMPLETED", 0);
            GUI_DispString(80, 150, (u8 *)"SPI Flash bytes:", 0);
            GUI_DispDec(220, 150, g_spiFlashUsedBytes, 8, 1, RIGHT);
        }
        else
        {
            GUI_DispString(80, 110, (u8 *)"UPDATE FAILED", 0);
            GUI_DispString(80, 150, (u8 *)"Check SD files and Flash", 0);
        }
    }

    return updateOk;
}

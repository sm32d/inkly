//! Native Windows printing. WebView2's own print preview hangs in this app, so the web layer
//! draws each page to a JPEG and hands it to the Windows print dialog and GDI here.
//!
//! Flow: `begin` shows the standard Windows Print dialog (printer, copies, page range, Microsoft
//! Print to PDF, ...) and starts a document; `page` prints one JPEG, fitted and centred on the sheet
//! (switching the printer to landscape or portrait to suit the page); `end` finishes or cancels.

use std::mem::size_of;
use std::sync::Mutex;

use windows::Win32::Foundation::{GlobalFree, HWND};
use windows::Win32::Graphics::Gdi::*;
use windows::Win32::Storage::Xps::*;
use windows::Win32::System::Memory::*;
use windows::Win32::UI::Controls::Dialogs::*;
use windows::core::PCWSTR;

struct Job {
  hdc: HDC,
  /// Copy of the printer's DEVMODE (u64 words keep it aligned), used to flip orientation per page.
  devmode: Vec<u64>,
  landscape: bool,
}
// A GDI device context is only touched from the main thread (sync Tauri commands run there).
unsafe impl Send for Job {}

static JOB: Mutex<Option<Job>> = Mutex::new(None);

#[derive(serde::Serialize)]
pub struct Plan {
  /// 1-based page numbers the user chose to print, in order.
  pub pages: Vec<u32>,
}

fn is_landscape(hdc: HDC) -> bool {
  unsafe { GetDeviceCaps(Some(hdc), HORZRES) > GetDeviceCaps(Some(hdc), VERTRES) }
}

/// Show the Print dialog. `Ok(None)` means the user cancelled.
pub fn begin(hwnd: HWND, title: &str, count: u32) -> Result<Option<Plan>, String> {
  if JOB.lock().map_err(|e| e.to_string())?.is_some() {
    return Err("A print job is already running.".into());
  }
  if count == 0 {
    return Err("There is nothing to print.".into());
  }
  unsafe {
    let mut ranges = vec![PRINTPAGERANGE { nFromPage: 1, nToPage: count }; 16];
    let mut pd = PRINTDLGEXW::default();
    pd.lStructSize = size_of::<PRINTDLGEXW>() as u32;
    pd.hwndOwner = hwnd;
    pd.Flags = PD_RETURNDC | PD_NOSELECTION | PD_NOCURRENTPAGE | PD_USEDEVMODECOPIESANDCOLLATE;
    pd.nMaxPageRanges = ranges.len() as u32;
    pd.nPageRanges = 1;
    pd.lpPageRanges = ranges.as_mut_ptr();
    pd.nMinPage = 1;
    pd.nMaxPage = count;
    pd.nCopies = 1;
    pd.nStartPage = START_PAGE_GENERAL;

    PrintDlgExW(&mut pd).map_err(|e| format!("Couldn't open the print dialog: {e}"))?;

    // Keep a copy of the DEVMODE, then release the dialog's global memory.
    let mut devmode: Vec<u64> = Vec::new();
    if !pd.hDevMode.is_invalid() {
      let p = GlobalLock(pd.hDevMode) as *const DEVMODEW;
      if !p.is_null() {
        let n = (*p).dmSize as usize + (*p).dmDriverExtra as usize;
        devmode = vec![0u64; n.div_ceil(8)];
        std::ptr::copy_nonoverlapping(p as *const u8, devmode.as_mut_ptr() as *mut u8, n);
      }
      let _ = GlobalUnlock(pd.hDevMode);
      let _ = GlobalFree(Some(pd.hDevMode));
    }
    if !pd.hDevNames.is_invalid() {
      let _ = GlobalFree(Some(pd.hDevNames));
    }

    if pd.dwResultAction != PD_RESULT_PRINT {
      if !pd.hDC.is_invalid() {
        let _ = DeleteDC(pd.hDC);
      }
      return Ok(None);
    }
    if pd.hDC.is_invalid() {
      return Err("Windows didn't give Inkly a printer to draw on.".into());
    }

    let pages: Vec<u32> = if pd.Flags.0 & PD_PAGENUMS.0 != 0 {
      let n = (pd.nPageRanges as usize).min(ranges.len());
      let mut v = Vec::new();
      for r in &ranges[..n] {
        let (a, b) = (r.nFromPage.min(r.nToPage), r.nFromPage.max(r.nToPage));
        v.extend(a.max(1)..=b.min(count));
      }
      v
    } else {
      (1..=count).collect()
    };
    if pages.is_empty() {
      let _ = DeleteDC(pd.hDC);
      return Ok(None);
    }

    let name: Vec<u16> = title.encode_utf16().chain(std::iter::once(0)).collect();
    let di = DOCINFOW {
      cbSize: size_of::<DOCINFOW>() as i32,
      lpszDocName: PCWSTR(name.as_ptr()),
      ..Default::default()
    };
    if StartDocW(pd.hDC, &di) <= 0 {
      let _ = DeleteDC(pd.hDC);
      return Err("The printer didn't accept the document.".into());
    }
    *JOB.lock().map_err(|e| e.to_string())? = Some(Job { hdc: pd.hDC, devmode, landscape: is_landscape(pd.hDC) });
    Ok(Some(Plan { pages }))
  }
}

/// Print one page from JPEG bytes, scaled to fit the sheet and centred.
pub fn page(jpeg: &[u8]) -> Result<(), String> {
  let img = image::load_from_memory_with_format(jpeg, image::ImageFormat::Jpeg)
    .map_err(|e| format!("Couldn't read the page image: {e}"))?
    .to_rgb8();
  let (w, h) = img.dimensions();
  let mut guard = JOB.lock().map_err(|e| e.to_string())?;
  let job = guard.as_mut().ok_or("There is no print job.")?;
  unsafe {
    let want_landscape = w > h;
    if want_landscape != job.landscape && !job.devmode.is_empty() {
      let dm = job.devmode.as_mut_ptr() as *mut DEVMODEW;
      (*dm).dmFields |= DM_ORIENTATION;
      (*dm).Anonymous1.Anonymous1.dmOrientation = if want_landscape { DMORIENT_LANDSCAPE } else { DMORIENT_PORTRAIT } as i16;
      ResetDCW(job.hdc, dm);
      job.landscape = is_landscape(job.hdc);
    }

    if StartPage(job.hdc) <= 0 {
      return Err("The printer rejected a page.".into());
    }
    let pw = GetDeviceCaps(Some(job.hdc), HORZRES);
    let ph = GetDeviceCaps(Some(job.hdc), VERTRES);
    let scale = (pw as f64 / w as f64).min(ph as f64 / h as f64);
    let dw = ((w as f64 * scale) as i32).max(1);
    let dh = ((h as f64 * scale) as i32).max(1);

    // 24-bit BGR, top-down, rows padded to 4 bytes.
    let stride = (w as usize * 3).div_ceil(4) * 4;
    let mut bgr = vec![0u8; stride * h as usize];
    for (y, row) in img.rows().enumerate() {
      let out = &mut bgr[y * stride..];
      for (x, p) in row.enumerate() {
        out[x * 3] = p[2];
        out[x * 3 + 1] = p[1];
        out[x * 3 + 2] = p[0];
      }
    }
    let bmi = BITMAPINFO {
      bmiHeader: BITMAPINFOHEADER {
        biSize: size_of::<BITMAPINFOHEADER>() as u32,
        biWidth: w as i32,
        biHeight: -(h as i32),
        biPlanes: 1,
        biBitCount: 24,
        biCompression: BI_RGB.0,
        ..Default::default()
      },
      ..Default::default()
    };
    SetStretchBltMode(job.hdc, HALFTONE);
    let _ = SetBrushOrgEx(job.hdc, 0, 0, None);
    StretchDIBits(
      job.hdc,
      (pw - dw) / 2,
      (ph - dh) / 2,
      dw,
      dh,
      0,
      0,
      w as i32,
      h as i32,
      Some(bgr.as_ptr() as *const _),
      &bmi,
      DIB_RGB_COLORS,
      SRCCOPY,
    );
    if EndPage(job.hdc) <= 0 {
      return Err("The printer stopped while printing a page.".into());
    }
  }
  Ok(())
}

/// Finish the job (or cancel it) and release the printer.
pub fn end(abort: bool) {
  if let Ok(mut g) = JOB.lock() {
    if let Some(job) = g.take() {
      unsafe {
        if abort {
          let _ = AbortDoc(job.hdc);
        } else {
          let _ = EndDoc(job.hdc);
        }
        let _ = DeleteDC(job.hdc);
      }
    }
  }
}

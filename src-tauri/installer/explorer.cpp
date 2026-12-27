#define UNICODE
#pragma comment(linker, "/EXPORT:DllGetClassObject")
#pragma comment(linker, "/EXPORT:DllCanUnloadNow")
#define NOMINMAX
#include <windows.h>
#include <shobjidl.h>
#include <shlwapi.h>
#include <wrl.h>
#include <string>
#include <vector>
#include <algorithm>
using namespace Microsoft::WRL;
using namespace std;
extern "C" IMAGE_DOS_HEADER __ImageBase;
constexpr GUID combine = {0x73ea9337,0x8574,0x46a1,{0xb3,0x8e,0x74,0x03,0x41,0x30,0x2c,0xc1}};

constexpr GUID quick = {0x73ea9337,0x8574,0x46a1,{0xb3,0x8e,0x74,0x03,0x41,0x30,0x2c,0xc3}};
constexpr GUID arrange = {0x73ea9337,0x8574,0x46a1,{0xb3,0x8e,0x74,0x03,0x41,0x30,0x2c,0xc2}};
enum class Action { Menu, Quick, Arrange };

static bool selection(IShellItemArray* items, vector<wstring>& paths) {
    wchar_t local[32768];
    const auto size = GetEnvironmentVariableW(L"LOCALAPPDATA",local,32768);
    if (size && size<32768 && GetFileAttributesW((wstring(local)+LR"(\app.inkly.desktop\hide-explorer-actions)").c_str())!=INVALID_FILE_ATTRIBUTES) return false;
    DWORD n = 0;
    if (!items || FAILED(items->GetCount(&n)) || !n) return false;
    for (DWORD i=0; i<n; i++) {
        ComPtr<IShellItem> item;
        PWSTR path = nullptr;
        if (FAILED(items->GetItemAt(i,&item)) || FAILED(item->GetDisplayName(SIGDN_FILESYSPATH,&path))) return false;
        paths.emplace_back(path);
        CoTaskMemFree(path);
        if (!PathMatchSpecW(paths.back().c_str(),L"*.png;*.jpg;*.jpeg;*.webp;*.bmp;*.gif;*.avif;*.heic;*.heif;*.pdf")) return false;
    }
    return true;
}

static bool canQuick(const vector<wstring>& paths) {
    return paths.size()>1 || !PathMatchSpecW(paths[0].c_str(),L"*.pdf");
}

// Pass one selection in a private child environment. No shell quoting, temp files or command-line length limit.
static wstring executable() {
    wchar_t dll[32768];
    DWORD len = GetModuleFileNameW((HMODULE)&__ImageBase,dll,32768);
    if (!len || len>=32768) return {};
    wstring exe(dll);
    exe = exe.substr(0,exe.find_last_of(L'\\')+1)+L"inkly.exe";
    return exe;
}

static HRESULT launch(const vector<wstring>& paths, Action action) {
    const auto exe = executable();
    if (exe.empty()) return E_FAIL;
    wstring cmd = L"\""+exe+(action==Action::Arrange ? L"\" --inkly-arrange" : L"\" --inkly-combine");
    vector<wstring> vars;
    auto block = GetEnvironmentStringsW();
    if (!block) return E_FAIL;
    for (auto p=block; *p; p+=wcslen(p)+1)
        if (_wcsnicmp(p,L"INKLY_INPUT_",12)) vars.emplace_back(p);
    FreeEnvironmentStringsW(block);
    vars.emplace_back(L"INKLY_INPUT_COUNT="+to_wstring(paths.size()));
    for (size_t i=0;i<paths.size();++i) vars.emplace_back(L"INKLY_INPUT_"+to_wstring(i)+L"="+paths[i]);
    sort(vars.begin(),vars.end(),[](auto& a,auto& b){ return _wcsicmp(a.c_str(),b.c_str())<0; });
    wstring env;
    for (auto& v:vars) { env+=v; env+=L'\0'; }
    STARTUPINFOW si{sizeof(si)};
    PROCESS_INFORMATION pi{};
    if (!CreateProcessW(exe.c_str(),cmd.data(),nullptr,nullptr,FALSE,CREATE_UNICODE_ENVIRONMENT,env.data(),nullptr,&si,&pi))
        return HRESULT_FROM_WIN32(GetLastError());
    CloseHandle(pi.hThread);
    CloseHandle(pi.hProcess);
    return S_OK;
}

class Command final : public RuntimeClass<RuntimeClassFlags<ClassicCom>,IExplorerCommand> {
public:
    Action action = Action::Menu;
    HRESULT STDMETHODCALLTYPE GetTitle(IShellItemArray* items, PWSTR* out) override {
        if (action==Action::Menu) return SHStrDupW(L"Inkly",out);
        if (action==Action::Arrange) return SHStrDupW(L"Combine and arrange…",out);
        DWORD n=0;
        if (items) items->GetCount(&n);
        return SHStrDupW(n==1 ? L"Convert to PDF" : L"Combine into PDF",out);
    }
    HRESULT STDMETHODCALLTYPE GetIcon(IShellItemArray*,PWSTR* out) override try {
        *out = nullptr;
        const auto exe = executable();
        if (exe.empty()) return E_FAIL;
        return SHStrDupW((exe+L",0").c_str(),out);
    } catch (...) {return E_OUTOFMEMORY;}
    HRESULT STDMETHODCALLTYPE GetToolTip(IShellItemArray*,PWSTR*) override {return E_NOTIMPL;}
    HRESULT STDMETHODCALLTYPE GetCanonicalName(GUID* id) override {*id=action==Action::Menu ? combine : action==Action::Quick ? quick : arrange;return S_OK;}
    HRESULT STDMETHODCALLTYPE GetState(IShellItemArray* items, BOOL, EXPCMDSTATE* state) override try {
        vector<wstring> paths;
        *state=selection(items,paths) && (action!=Action::Quick || canQuick(paths)) ? ECS_ENABLED : ECS_HIDDEN;
        return S_OK;
    } catch (...) {return E_FAIL;}
    HRESULT STDMETHODCALLTYPE Invoke(IShellItemArray* items,IBindCtx*) override try {
        vector<wstring> paths;
        if (action==Action::Menu) return E_NOTIMPL;
        if (!selection(items,paths) || (action==Action::Quick && !canQuick(paths))) return E_INVALIDARG;
        return launch(paths,action);
    } catch (...) {return E_FAIL;}
    HRESULT STDMETHODCALLTYPE GetFlags(EXPCMDFLAGS* flags) override {*flags=action==Action::Menu ? ECF_HASSUBCOMMANDS : ECF_DEFAULT;return S_OK;}
    HRESULT STDMETHODCALLTYPE EnumSubCommands(IEnumExplorerCommand** out) override;
};

// Explorer clones and resets this cursor independently for each menu surface.
class Children final : public RuntimeClass<RuntimeClassFlags<ClassicCom>,IEnumExplorerCommand> {
    ULONG index=0;
public:
    HRESULT STDMETHODCALLTYPE Next(ULONG count,IExplorerCommand** out,ULONG* fetched) override {
        if (!out || (!fetched && count!=1)) return E_POINTER;
        ULONG done=0;
        if (fetched) *fetched=0;
        while (done<count && index<2) {
            auto child=Make<Command>();
            if (!child) {
                while (done) out[--done]->Release();
                return E_OUTOFMEMORY;
            }
            child->action=index++==0 ? Action::Quick : Action::Arrange;
            out[done++]=child.Detach();
        }
        if (fetched) *fetched=done;
        return done==count ? S_OK : S_FALSE;
    }
    HRESULT STDMETHODCALLTYPE Skip(ULONG count) override {
        const auto advance=min(count,2UL-index);
        index+=advance;
        return advance==count ? S_OK : S_FALSE;
    }
    HRESULT STDMETHODCALLTYPE Reset() override {index=0;return S_OK;}
    HRESULT STDMETHODCALLTYPE Clone(IEnumExplorerCommand** out) override {
        if (!out) return E_POINTER;
        auto copy=Make<Children>();
        if (!copy) return E_OUTOFMEMORY;
        copy->index=index;
        *out=copy.Detach();
        return S_OK;
    }
};

HRESULT Command::EnumSubCommands(IEnumExplorerCommand** out) {
    if (!out) return E_POINTER;
    *out=nullptr;
    if (action!=Action::Menu) return E_NOTIMPL;
    *out=Make<Children>().Detach();
    return *out ? S_OK : E_OUTOFMEMORY;
}
class Factory final : public RuntimeClass<RuntimeClassFlags<ClassicCom>,IClassFactory> {
public:
    HRESULT STDMETHODCALLTYPE CreateInstance(IUnknown* outer,REFIID iid,void** out) override {
        if (outer) return CLASS_E_NOAGGREGATION;
        auto cmd=Make<Command>();
        if (!cmd) return E_OUTOFMEMORY;
        return cmd.CopyTo(iid,out);
    }
    HRESULT STDMETHODCALLTYPE LockServer(BOOL lock) override {
        auto& m=Module<InProc>::GetModule();
        if(lock) m.IncrementObjectCount(); else m.DecrementObjectCount();
        return S_OK;
    }
};
STDAPI DllGetClassObject(REFCLSID id,REFIID iid,void** out) {
    if (id!=combine) return CLASS_E_CLASSNOTAVAILABLE;
    auto factory=Make<Factory>();
    if (!factory) return E_OUTOFMEMORY;
    return factory.CopyTo(iid,out);
}
STDAPI DllCanUnloadNow() {
    return Module<InProc>::GetModule().GetObjectCount()==0 ? S_OK : S_FALSE;
}

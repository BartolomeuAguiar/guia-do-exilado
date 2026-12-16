import { ChangeDetectionStrategy, Component, ElementRef, HostListener, viewChild } from '@angular/core';
import { bridge } from '../../core/bridge';

/**
 * Rota modular isolada (/build-forge) que hospeda o PoE 2 Build Forge 1.0
 * (Montador, Bases por Ato, Árvore Interativa e Auditor de Builds PoB2/Mobalytics/poe2.ninja/Maxroll)
 * com ponte segura postMessage -> Electron IPC (zero colisão de estilos e zero conflito com upstream).
 */
@Component({
  selector: 'app-build-forge',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="forge-wrap">
      <iframe
        #forgeFrame
        class="forge-frame"
        src="build-forge/index.html"
        title="PoE 2 Build Forge 1.0"
      ></iframe>
    </section>
  `,
  styleUrl: './build-forge.component.scss',
})
export class BuildForgeComponent {
  private readonly frameRef = viewChild<ElementRef<HTMLIFrameElement>>('forgeFrame');

  @HostListener('window:message', ['$event'])
  async onFrameMessage(ev: MessageEvent): Promise<void> {
    const win = this.frameRef()?.nativeElement?.contentWindow;
    if (!win || ev.source !== win) return;
    const data = ev.data;
    if (!data || typeof data !== 'object') return;

    if (data.type === 'build-forge:import-url' && typeof data.reqId === 'string') {
      const url = typeof data.url === 'string' ? data.url : '';
      let result;
      try {
        if (bridge.buildForge?.importUrl) {
          result = await bridge.buildForge.importUrl(url);
        } else {
          result = {
            ok: false,
            code: 'BRIDGE_MISSING',
            error: 'Importação direta por URL requer o aplicativo desktop Electron.',
            hint: 'Cole o código PoB2 (eN...) ou solte o arquivo .build diretamente aqui.',
          };
        }
      } catch (err) {
        result = {
          ok: false,
          code: 'IPC_ERROR',
          error: err instanceof Error ? err.message : String(err),
        };
      }
      win.postMessage({ type: 'build-forge:import-url:reply', reqId: data.reqId, result }, '*');
      return;
    }

    if (data.type === 'build-forge:copy' && typeof data.text === 'string') {
      void bridge.clipboard.write(data.text);
      return;
    }

    if (data.type === 'build-forge:open-external' && typeof data.url === 'string') {
      void bridge.files.openExternal(data.url);
    }
  }
}

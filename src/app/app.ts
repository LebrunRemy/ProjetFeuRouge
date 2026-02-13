import { CommonModule } from '@angular/common';
import { Component, computed, effect, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { HttpErrorResponse } from '@angular/common/http';

import { environment } from '../environments/environment';
import { TrafficLightService } from './traffic-light.service';

type LightStatus = 0 | 1 | 2 | 3 | null;

type LightItem = {
  id: string;
  label: string;
  ip: string;
  proxy: string;
  statusCode: LightStatus;
  lastUpdated: Date | null;
  lastMessage: string;
};

@Component({
  selector: 'app-root',
  imports: [CommonModule, FormsModule],
  templateUrl: './app.html',
  styleUrl: './app.css'
})
export class App {
  protected readonly title = signal('Feu Rouge');

  readonly lights = signal<LightItem[]>([
    {
      id: 'feu-a',
      label: 'Feu A',
      ip: '192.168.2.250',
      proxy: '/feu-a',
      statusCode: null,
      lastUpdated: null,
      lastMessage: ''
    },
    {
      id: 'feu-b',
      label: 'Feu B',
      ip: '192.168.2.127',
      proxy: '/feu-b',
      statusCode: null,
      lastUpdated: null,
      lastMessage: ''
    },
    {
      id: 'feu-c',
      label: 'Feu C',
      ip: '192.168.2.10',
      proxy: '/feu-c',
      statusCode: null,
      lastUpdated: null,
      lastMessage: ''
    }
  ]);

  readonly selectedLightId = signal('feu-c');
  readonly selectedLight = computed(() =>
    this.lights().find((light) => light.id === this.selectedLightId())
  );
  readonly baseUrl = computed(() => this.selectedLight()?.proxy ?? environment.trafficLightBaseUrl);

  readonly autoRefresh = signal(true);
  readonly refreshIntervalMs = signal(2000);

  readonly statusCode = computed(() => this.selectedLight()?.statusCode ?? null);
  readonly statusLabel = computed(() => this.describeStatus(this.statusCode()));
  readonly lastMessage = signal('');
  readonly lastUpdated = computed(() => this.selectedLight()?.lastUpdated ?? null);
  readonly isBusy = signal(false);

  readonly timedRed = signal(30);
  readonly timedYellow = signal(3);
  readonly timedGreen = signal(30);

  readonly statusLight = computed(() => {
    const code = this.statusCode();
    if (code === 1) return 'red';
    if (code === 2) return 'yellow';
    if (code === 3) return 'green';
    return 'off';
  });

  constructor(private readonly trafficLight: TrafficLightService) {
    effect((onCleanup) => {
      void this.baseUrl();
      if (!this.autoRefresh()) {
        return;
      }
      const interval = window.setInterval(() => {
        void this.refreshAllStatuses();
      }, this.refreshIntervalMs());
      void this.refreshAllStatuses();
      onCleanup(() => window.clearInterval(interval));
    });

    effect(() => {
      void this.selectedLightId();
      void this.refreshSelectedStatus();
    });
  }

  async refreshStatus() {
    await this.refreshSelectedStatus();
  }

  async refreshSelectedStatus() {
    const light = this.selectedLight();
    if (!light) {
      return;
    }
    await this.refreshLightStatus(light, { quiet: true });
  }

  async refreshAllStatuses() {
    const lights = this.lights();
    await Promise.all(lights.map((light) => this.refreshLightStatus(light, { quiet: true })));
  }

  async setRed() {
    await this.runCommand(async () => {
      const response = await firstValueFrom(this.trafficLight.red(this.baseUrl()));
      this.lastMessage.set(response);
      this.updateSelectedStatus(1, response);
    });
  }

  async setYellow() {
    await this.runCommand(async () => {
      const response = await firstValueFrom(this.trafficLight.yellow(this.baseUrl()));
      this.lastMessage.set(response);
      this.updateSelectedStatus(2, response);
    });
  }

  async setGreen() {
    await this.runCommand(async () => {
      const response = await firstValueFrom(this.trafficLight.green(this.baseUrl()));
      this.lastMessage.set(response);
      this.updateSelectedStatus(3, response);
    });
  }

  async setOff() {
    await this.runCommand(async () => {
      const response = await firstValueFrom(this.trafficLight.off(this.baseUrl()));
      this.lastMessage.set(response);
      this.updateSelectedStatus(0, response);
    });
  }

  async setAuto() {
    await this.runCommand(async () => {
      const response = await firstValueFrom(this.trafficLight.auto(this.baseUrl()));
      this.lastMessage.set(response);
    });
  }

  async setTimed() {
    const red = Number(this.timedRed());
    const yellow = Number(this.timedYellow());
    const green = Number(this.timedGreen());
    await this.runCommand(async () => {
      const response = await firstValueFrom(this.trafficLight.timed(this.baseUrl(), red, yellow, green));
      this.lastMessage.set(response);
    });
  }

  async startStream() {
    await this.runCommand(async () => {
      const response = await firstValueFrom(this.trafficLight.startStream(this.baseUrl()));
      this.lastMessage.set(response);
    });
  }

  async stopStream() {
    await this.runCommand(async () => {
      const response = await firstValueFrom(this.trafficLight.stopStream(this.baseUrl()));
      this.lastMessage.set(response);
    });
  }

  async checkStream() {
    await this.runCommand(async () => {
      const response = await firstValueFrom(this.trafficLight.checkStream(this.baseUrl()));
      this.lastMessage.set(response);
    });
  }

  async diagnose() {
    await this.runCommand(async () => {
      const response = await firstValueFrom(this.trafficLight.status(this.baseUrl()));
      const light = this.selectedLight();
      if (light) {
        this.updateLightStatus(light.id, response);
      }
    });
  }

  async shutdown() {
    if (!window.confirm('Couper le feu rouge maintenant ?')) {
      return;
    }
    await this.runCommand(async () => {
      const response = await firstValueFrom(this.trafficLight.shutdown(this.baseUrl()));
      this.lastMessage.set(response);
    });
  }

  describeStatus(code: number | null) {
    switch (code) {
      case 0:
        return 'Eteint';
      case 1:
        return 'Rouge';
      case 2:
        return 'Jaune';
      case 3:
        return 'Vert';
      default:
        return 'Inconnu';
    }
  }

  private async refreshLightStatus(light: LightItem, options?: { quiet?: boolean }) {
    const runner = async () => {
      const response = await firstValueFrom(this.trafficLight.status(light.proxy));
      this.updateLightStatus(light.id, response);
    };
    if (options?.quiet) {
      try {
        await runner();
      } catch (error) {
        this.setLightError(light.id, error);
      }
      return;
    }
    await this.runCommand(runner);
  }

  private updateSelectedStatus(code: LightStatus, response: string) {
    const selected = this.selectedLight();
    if (!selected) {
      return;
    }
    this.updateLightStatus(selected.id, String(code));
    this.lastMessage.set(response);
  }

  private updateLightStatus(lightId: string, response: string) {
    const trimmed = response.trim();
    const code = Number(trimmed);
    const status = Number.isInteger(code) && code >= 0 && code <= 3 ? (code as LightStatus) : null;
    this.lights.update((items) =>
      items.map((item) =>
        item.id === lightId
          ? {
              ...item,
              statusCode: status,
              lastUpdated: new Date(),
              lastMessage: response
            }
          : item
      )
    );
  }

  private setLightError(lightId: string, error: unknown) {
    const message = this.extractError(error);
    this.lights.update((items) =>
      items.map((item) =>
        item.id === lightId
          ? {
              ...item,
              statusCode: null,
              lastUpdated: new Date(),
              lastMessage: message
            }
          : item
      )
    );
  }

  private async runCommand(task: () => Promise<void>, options?: { quiet?: boolean }) {
    if (!options?.quiet) {
      this.isBusy.set(true);
    }
    try {
      await task();
    } catch (error) {
      this.lastMessage.set(this.extractError(error));
    } finally {
      if (!options?.quiet) {
        this.isBusy.set(false);
      }
    }
  }

  private extractError(error: unknown) {
    if (error instanceof HttpErrorResponse) {
      const detail = typeof error.error === 'string' ? error.error : '';
      const urlInfo = error.url ? ` (${error.url})` : '';
      const statusLine = `HTTP ${error.status} ${error.statusText || ''}`.trim();
      return detail ? `${statusLine}${urlInfo}: ${detail}` : `${statusLine}${urlInfo}`;
    }
    if (error && typeof error === 'object' && 'message' in error) {
      const message = (error as { message?: string }).message;
      if (message) {
        return message;
      }
    }
    return 'Erreur de communication';
  }
}

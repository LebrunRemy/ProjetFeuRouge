import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';

@Injectable({ providedIn: 'root' })
export class TrafficLightService {
  constructor(private readonly http: HttpClient) {}

  status(baseUrl: string) {
    return this.getText(baseUrl, 'status');
  }

  shutdown(baseUrl: string) {
    return this.getText(baseUrl, 'shutdown');
  }

  auto(baseUrl: string) {
    return this.timed(baseUrl, 0, 0, 0);
  }

  red(baseUrl: string) {
    return this.getText(baseUrl, 'immediate/red');
  }

  yellow(baseUrl: string) {
    return this.getText(baseUrl, 'immediate/yellow');
  }

  green(baseUrl: string) {
    return this.getText(baseUrl, 'immediate/green');
  }

  off(baseUrl: string) {
    return this.getText(baseUrl, 'immediate/off');
  }

  timed(baseUrl: string, red: number, yellow: number, green: number) {
    return this.getText(baseUrl, `timed/${red}/${yellow}/${green}`);
  }

  startStream(baseUrl: string) {
    return this.getText(baseUrl, 'start_stream');
  }

  stopStream(baseUrl: string) {
    return this.getText(baseUrl, 'close_stream');
  }

  checkStream(baseUrl: string) {
    return this.getText(baseUrl, 'check_stream');
  }

  private getText(baseUrl: string, path: string) {
    const url = `${this.normalizeBaseUrl(baseUrl)}/${path}`;
    return this.http.get(url, { responseType: 'text' });
  }

  private normalizeBaseUrl(input: string) {
    let url = input.trim();
    if (url.startsWith('/')) {
      return url.replace(/\/+$/, '');
    }
    if (!/^https?:\/\//i.test(url)) {
      url = `http://${url}`;
    }
    return url.replace(/\/+$/, '');
  }
}

// Import Node.js Dependencies
import {
  PerformanceObserver,
  monitorEventLoopDelay,
  performance,
  type EventLoopUtilization
} from "node:perf_hooks";
import type { Server } from "node:http";
import type { Socket } from "node:net";

// CONSTANTS
const kBytesPerMb = 1024 * 1024;

export interface ServerSample {
  cpuMs: number;
  elu: number;
  loopDelayP99Ms: number;
  heapUsedMb: number;
  rssMb: number;
  gcCount: number;
  gcPauseMs: number;
  wireBytes: number;
}

export class ServerProbe {
  #loopDelay = monitorEventLoopDelay({ resolution: 1 });
  #gcCount = 0;
  #gcPauseMs = 0;
  #cpu = process.cpuUsage();
  #elu: EventLoopUtilization = performance.eventLoopUtilization();
  #sockets = new Set<Socket>();
  #closedBytes = 0;
  #markedBytes = 0;

  constructor(
    httpServer: Server
  ) {
    httpServer.on("connection", (socket) => {
      this.#sockets.add(socket);
      socket.once("close", () => {
        this.#sockets.delete(socket);
        this.#closedBytes += socket.bytesWritten;
      });
    });
    this.#loopDelay.enable();
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) {
        this.#gcCount++;
        this.#gcPauseMs += entry.duration;
      }
    }).observe({ entryTypes: ["gc"] });
  }

  mark(): void {
    this.#loopDelay.reset();
    this.#gcCount = 0;
    this.#gcPauseMs = 0;
    this.#cpu = process.cpuUsage();
    this.#elu = performance.eventLoopUtilization();
    this.#markedBytes = this.#writtenBytes;
  }

  get #writtenBytes(): number {
    let total = this.#closedBytes;
    for (const socket of this.#sockets) {
      total += socket.bytesWritten;
    }

    return total;
  }

  sample(): ServerSample {
    const cpu = process.cpuUsage(this.#cpu);
    const memory = process.memoryUsage();

    return {
      cpuMs: (cpu.user + cpu.system) / 1_000,
      elu: performance.eventLoopUtilization(this.#elu).utilization,
      loopDelayP99Ms: this.#loopDelay.percentile(99) / 1e6,
      heapUsedMb: memory.heapUsed / kBytesPerMb,
      rssMb: memory.rss / kBytesPerMb,
      gcCount: this.#gcCount,
      gcPauseMs: this.#gcPauseMs,
      wireBytes: this.#writtenBytes - this.#markedBytes
    };
  }
}

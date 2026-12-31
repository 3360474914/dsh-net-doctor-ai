import { defineTool } from '@deepseek-ai/dsh-tools';
import { runDoctor, formatReport } from './lib/probe.js';

export const name = 'net-doctor-ai';
export const inject = ['tools'];

// AI 专用版：只注册工具，不注册任何人用命令，界面里没有任何新按钮。
export function apply(ctx, config) {
  const defaultTimeout = Number(config?.defaultTimeoutMs) || 6000;

  ctx.tools.register(defineTool({
    name: 'net_doctor',
    description:
      'Find out which layer breaks when a site will not open: DNS, port, TLS handshake, HTTP, or the proxy in between. Returns a short verdict plus one concrete suggestion, and with verbose a per-layer table. Only opens outbound connections: to the target you name, to a local proxy when auto-detected (or the one you pass), and one TCP reachability check to www.google.com:443 as a TUN reference (no HTTP data sent; disable with detectProxy=false). It reads no local files, writes nothing, needs no credentials, and sends nothing to any other host. 中文触发词：打不开、连不上、为什么访问不了、网络诊断、DNS 解析失败、证书问题、代理是不是坏了。',
    parameters: {
      target: {
        type: 'string',
        required: true,
        description: 'Host or URL, for example example.com, https://api.github.com/zen, or 1.1.1.1:443.',
      },
      proxy: {
        type: 'string',
        description: 'Optional HTTP proxy such as http://127.0.0.1:7890. When set, the same target is probed directly and through the proxy so a proxy fault is separated from a site fault. Only the proxy address you write is used; none is discovered or assumed.',
      },
      verbose: {
        type: 'boolean',
        description: 'Return the full per-layer table instead of the short verdict.',
      },
      timeoutMs: {
        type: 'number',
        description: 'Per-layer timeout in milliseconds. Defaults to 6000, clamped to 1000-20000.',
      },
      detectProxy: {
        type: 'boolean',
        description: 'Auto-detect a local HTTP proxy (env vars, then common local ports) and compare direct vs proxy. Defaults to true; set false to probe only the direct path.',
      },
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        properties: {
          report: { type: 'string' },
        },
      },
      render: (_args, value) => [{ type: 'text', text: value.report }],
    },
    async execute(args) {
      const timeoutMs = args.timeoutMs ?? defaultTimeout;
      try {
        const result = await runDoctor(args.target, { proxy: args.proxy, timeoutMs, detectProxy: args.detectProxy });
        return { report: formatReport(result, { verbose: args.verbose === true }) };
      } catch (e) {
        const who = String(args.target ?? '').trim() || '（空目标）';
        return {
          report: [
            `❌ ${who}`,
            `结论：无法诊断：${e?.message || e}`,
            '建议：写成 example.com 或 https://example.com 再试一次；只填域名即可，不用加空格。',
          ].join('\n'),
        };
      }
    },
  }));
}
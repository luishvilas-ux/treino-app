"use client";

import { useEffect, useState, useTransition } from "react";
import { Bell, BellOff, Send } from "lucide-react";
import type { ActionState } from "@/lib/action-state";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { FormMessage } from "@/components/ui/form-message";
import { cn } from "@/lib/utils";
import { removePushSubscription, savePushSubscription, saveTrainingDays, sendTestPush } from "./actions";

const DAYS = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

type Support = "checking" | "ok" | "unsupported" | "ios-install" | "denied";

function urlBase64ToUint8Array(base64: string) {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + padding).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

export function NotificationSettings({
  vapidPublicKey,
  role,
  trainingDays,
}: {
  vapidPublicKey: string | null;
  role: "trainer" | "student";
  trainingDays: number[];
}) {
  const [support, setSupport] = useState<Support>("checking");
  const [subscribed, setSubscribed] = useState(false);
  const [days, setDays] = useState(trainingDays);
  const [message, setMessage] = useState<ActionState>();
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    (async () => {
      const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
      const standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone;
      if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
        setSupport(ios && !standalone ? "ios-install" : "unsupported");
        return;
      }
      if (Notification.permission === "denied") setSupport("denied");
      else setSupport("ok");
      const reg = await navigator.serviceWorker.getRegistration("/sw.js");
      const sub = await reg?.pushManager.getSubscription();
      setSubscribed(!!sub);
    })();
  }, []);

  const run = (fn: () => Promise<ActionState>) =>
    startTransition(async () => {
      setMessage(undefined);
      setMessage(await fn());
    });

  async function enable(): Promise<ActionState> {
    if (!vapidPublicKey) return { error: "Notificações ainda não configuradas no servidor." };
    const permission = await Notification.requestPermission();
    if (permission !== "granted") {
      if (permission === "denied") setSupport("denied");
      return { error: "Você não permitiu as notificações." };
    }
    const reg = await navigator.serviceWorker.register("/sw.js");
    await navigator.serviceWorker.ready;
    const sub =
      (await reg.pushManager.getSubscription()) ??
      (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(vapidPublicKey) }));
    const result = await savePushSubscription(sub.toJSON());
    if (!result.error) setSubscribed(true);
    return result;
  }

  async function disable(): Promise<ActionState> {
    const reg = await navigator.serviceWorker.getRegistration("/sw.js");
    const sub = await reg?.pushManager.getSubscription();
    if (sub) {
      await removePushSubscription(sub.endpoint);
      await sub.unsubscribe();
    }
    setSubscribed(false);
    return { success: "Notificações desativadas neste aparelho." };
  }

  const what =
    role === "student"
      ? "Lembrete nos seus dias de treino e aviso quando a ficha estiver perto de vencer."
      : "Resumo diário: alunos sumidos, fichas vencendo e mensalidades atrasadas.";

  return (
    <Card className="flex flex-col gap-4 p-4">
      <div className="flex items-start gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-brand-50 text-brand-700">
          <Bell className="size-5" />
        </span>
        <div>
          <p className="font-semibold">Notificações no celular</p>
          <p className="text-sm text-zinc-500">{what} Chegam por volta das 9h.</p>
        </div>
      </div>

      {support === "ios-install" && (
        <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
          No iPhone, primeiro instale o app: toque em <strong>Compartilhar</strong> (quadrado com seta) →{" "}
          <strong>Adicionar à Tela de Início</strong>. Depois abra o app pelo ícone e volte aqui.
        </p>
      )}
      {support === "unsupported" && (
        <p className="rounded-lg bg-zinc-50 p-3 text-sm text-zinc-600">Este navegador não aceita notificações. Tente pelo Chrome ou instale o app.</p>
      )}
      {support === "denied" && (
        <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
          As notificações foram bloqueadas. Libere nas configurações do navegador/celular (permissões do site) e tente de novo.
        </p>
      )}

      {(support === "ok" || support === "denied") && (
        <div className="flex flex-wrap gap-2">
          {subscribed ? (
            <>
              <Button variant="outline" disabled={pending} onClick={() => run(sendTestPush)}>
                <Send /> Enviar teste
              </Button>
              <Button variant="ghost" disabled={pending} onClick={() => run(disable)}>
                <BellOff /> Desativar
              </Button>
            </>
          ) : (
            <Button disabled={pending || support === "denied"} onClick={() => run(enable)}>
              <Bell /> Ativar notificações
            </Button>
          )}
        </div>
      )}

      {role === "student" && (
        <div>
          <p className="text-sm font-medium">Em quais dias você treina?</p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {DAYS.map((d, i) => {
              const on = days.includes(i);
              return (
                <button
                  key={d}
                  type="button"
                  aria-pressed={on}
                  disabled={pending}
                  onClick={() => {
                    const next = on ? days.filter((x) => x !== i) : [...days, i];
                    setDays(next);
                    run(() => saveTrainingDays(next));
                  }}
                  className={cn(
                    "h-10 min-w-12 rounded-lg border px-2 text-sm font-medium",
                    on ? "border-brand-600 bg-brand-600 text-white" : "border-zinc-300 bg-surface text-zinc-600",
                  )}
                >
                  {d}
                </button>
              );
            })}
          </div>
          <p className="mt-1 text-xs text-zinc-500">Nesses dias, se você ainda não treinou, chega um lembrete com o próximo treino.</p>
        </div>
      )}

      <FormMessage state={message} />
    </Card>
  );
}

(function () {
  "use strict";

  const cfg = window.TRE_CONFIG || {};
  const cleanPhone = String(cfg.whatsappNumber || "").replace(/[^\d]/g, "");
  const isPhoneConfigured = cleanPhone.length >= 9 && !cleanPhone.includes("X");

  function trackEvent(name, data) {
    try {
      if (window.umami && typeof window.umami.track === "function") {
        window.umami.track(name, data || {});
      }
    } catch (_) {}
  }

  function buildWhatsAppUrl(message) {
    const encoded = encodeURIComponent(message);
    if (isPhoneConfigured) {
      return `https://wa.me/${cleanPhone}?text=${encoded}`;
    }
    return `https://wa.me/?text=${encoded}`;
  }

  // 1. Año dinámico en footer
  const yearEl = document.getElementById("currentYear");
  if (yearEl) {
    yearEl.textContent = String(new Date().getFullYear());
  }

  // 2. Configurar enlaces directos a WhatsApp y correo
  const defaultWaText =
    "Hola Tinguaro, vengo desde tre-rendimiento.com y me gustaría solicitar una valoración inicial de entrenamiento.";
  document.querySelectorAll(".js-whatsapp-direct").forEach((link) => {
    link.setAttribute("href", buildWhatsAppUrl(defaultWaText));
    link.addEventListener("click", () => {
      const ubicacion = link.closest("footer")
        ? "footer"
        : link.closest(".mobile-sticky-bar")
          ? "barra_movil"
          : "pagina";
      trackEvent("clic_whatsapp", { ubicacion });
    });
  });

  if (cfg.contactEmail) {
    document.querySelectorAll(".js-email-link").forEach((link) => {
      link.setAttribute("href", `mailto:${cfg.contactEmail}`);
    });
  }

  if (cfg.calendlyUrl) {
    document.querySelectorAll(".js-calendly-link").forEach((link) => {
      link.setAttribute("href", cfg.calendlyUrl);
      link.addEventListener("click", () => {
        const ubicacion = link.closest("footer") ? "footer" : "pagina";
        trackEvent("clic_calendly", { ubicacion });
      });
    });
  }

  // 3. Control opcional de visibilidad de precios
  document.querySelectorAll(".js-price").forEach((el) => {
    const price = el.getAttribute("data-price");
    if (cfg.showPrices === true && price) {
      el.innerHTML = `<strong>${price}</strong><span>/mes</span>`;
    } else {
      el.innerHTML = "<strong>A medida</strong><span> · según valoración</span>";
    }
  });

  // 4. Menú móvil accesible
  const menuToggle = document.getElementById("menuToggle");
  const mobileNav = document.getElementById("mobileNav");
  if (menuToggle && mobileNav) {
    menuToggle.addEventListener("click", () => {
      const expanded = menuToggle.getAttribute("aria-expanded") === "true";
      menuToggle.setAttribute("aria-expanded", String(!expanded));
      mobileNav.hidden = expanded;
    });

    mobileNav.querySelectorAll("a").forEach((a) => {
      a.addEventListener("click", () => {
        menuToggle.setAttribute("aria-expanded", "false");
        mobileNav.hidden = true;
      });
    });
  }

  // 5. Pre-selección de modalidad desde las tarjetas de planes
  const planHiddenInput = document.getElementById("planInteres");
  const formFeedback = document.getElementById("formFeedback");

  function showFeedback(text, type) {
    if (!formFeedback) return;
    formFeedback.textContent = text;
    formFeedback.className = `form-feedback is-${type}`;
    formFeedback.hidden = false;
  }

  document.querySelectorAll(".js-select-plan").forEach((btn) => {
    btn.addEventListener("click", () => {
      const planName = btn.getAttribute("data-plan") || "A definir en valoración";
      if (planHiddenInput) {
        planHiddenInput.value = planName;
      }
      trackEvent("clic_plan", { plan: planName });
      showFeedback(
        `Has preseleccionado: ${planName}. Completa los datos y revisaremos juntos si es la opción ideal para ti.`,
        "success"
      );
    });
  });

  // 6. Envío del Formulario de Valoración Inicial (WhatsApp + opcional Formspree)
  const form = document.getElementById("valuationForm");
  if (form) {
    form.addEventListener("submit", async (event) => {
      event.preventDefault();

      const nombre = form.nombre.value.trim();
      const contacto = form.contacto.value.trim();
      const disciplina = form.disciplina.value.trim();
      const objetivo = form.objetivo.value.trim();
      const horas = form.horas.value.trim();
      const dispositivos = form.dispositivos.value.trim();
      const freno = form.freno.value.trim();
      const planInteres = planHiddenInput ? planHiddenInput.value : "A definir";

      if (!nombre || !disciplina || !objetivo || !horas || !freno) {
        showFeedback(
          "Por favor, completa todos los campos marcados con asterisco (*) para poder valorar tu caso.",
          "error"
        );
        return;
      }

      const lines = [
        "Hola Tinguaro, solicito una VALORACIÓN INICIAL desde tre-rendimiento.com:",
        "",
        `• Nombre: ${nombre}`,
        contacto ? `• IG / Email: ${contacto}` : null,
        `• Disciplina: ${disciplina}`,
        `• Objetivo (medio y largo plazo): ${objetivo}`,
        `• Horas semanales reales: ${horas}`,
        `• Dispositivos: ${dispositivos}`,
        `• Mayor freno actual: ${freno}`,
        `• Modalidad de interés: ${planInteres}`
      ].filter(Boolean);

      const formattedMessage = lines.join("\n");

      const payload = {
        _subject: `Nueva valoración TRE — ${nombre} (${disciplina})`,
        fecha: new Date().toLocaleString("es-ES"),
        nombre,
        contacto,
        disciplina,
        objetivo,
        horas,
        dispositivos,
        freno,
        planInteres
      };

      // 1) Si configuró Formspree, enviar copia por email + registro en panel usando FormData (estándar oficial sin bloqueo CORS)
      let formspreeOk = false;
      if (cfg.formspreeEndpoint) {
        try {
          const fd = new FormData();
          Object.entries(payload).forEach(([k, v]) => fd.append(k, v || ""));
          const res = await fetch(cfg.formspreeEndpoint, {
            method: "POST",
            keepalive: true,
            headers: { Accept: "application/json" },
            body: fd
          });
          formspreeOk = res.ok;
        } catch (_) {
          // Si falla el envío secundario, WhatsApp sigue funcionando sin bloquear al usuario
        }
      }

      // 2) Si configuró Google Sheets Apps Script, registrar fila automáticamente
      if (cfg.googleSheetsWebhookUrl) {
        try {
          fetch(cfg.googleSheetsWebhookUrl, {
            method: "POST",
            mode: "no-cors",
            keepalive: true,
            headers: { "Content-Type": "text/plain;charset=utf-8" },
            body: JSON.stringify(payload)
          });
        } catch (_) {
          // No bloquea la apertura de WhatsApp
        }
      }

      trackEvent("envio_formulario", {
        disciplina,
        horas,
        plan: planInteres
      });

      const waUrl = buildWhatsAppUrl(formattedMessage);
      window.open(waUrl, "_blank", "noopener");

      if (!isPhoneConfigured) {
        showFeedback(
          "Resumen generado. Recuerda configurar tu número real de WhatsApp en config.js antes de publicar la web.",
          "success"
        );
      } else if (cfg.formspreeEndpoint && formspreeOk) {
        showFeedback(
          "¡Perfecto! Tu valoración ha quedado registrada y se ha abierto WhatsApp con el resumen listo para enviar.",
          "success"
        );
      } else {
        showFeedback(
          "¡Perfecto! Se ha abierto WhatsApp con tu resumen de valoración listo para enviar.",
          "success"
        );
      }
    });
  }
})();

import type { Metadata } from "next";
import LegalPage from "@/components/LegalPage";

export const metadata: Metadata = {
  title: "Поддержка — Семейный бюджет",
  description:
    "Поддержка приложения «Семейный бюджет»: контакты и ответы на частые вопросы.",
};

export default function SupportPage() {
  return (
    <LegalPage title="Поддержка «Семейного бюджета»" updated="28 декабря 2026 г.">
      <section lang="ru" className="legal-section">
        <p>
          Если что-то не работает, нужна помощь с аккаунтом или семьёй — напишите нам.
          Обычно отвечаем в течение 1–2 рабочих дней.
        </p>

        <h2>Контакты</h2>
        <p>
          Разработчик и оператор сервиса: Sergey Riabinin.
          <br />
          Email поддержки:{" "}
          <a href="mailto:info@riabinin.net">info@riabinin.net</a>.
        </p>
        <p>
          В письме укажите email аккаунта, опишите проблему и, если возможно, приложите
          скриншот. Пароль не присылайте.
        </p>

        <h2>Частые вопросы</h2>
        <h3>Можно ли пользоваться приложением без регистрации и интернета?</h3>
        <p>
          Да. На экране приветствия выберите «Вести без регистрации» — расходы, категории
          и теги будут храниться только на устройстве и работать офлайн.
        </p>

        <h3>Как пригласить семью?</h3>
        <p>
          Создайте семью в приложении или на сайте, откройте «Настройки» и передайте
          близким код приглашения из 8 символов. После регистрации они вводят этот код на
          экране «Присоединиться».
        </p>

        <h3>Где хранятся данные?</h3>
        <p>
          В локальном режиме — только на вашем устройстве. В облачном режиме — на сервере
          Timeweb Cloud (Россия), доступ к данным семьи есть только у её участников.
          Подробности — в{" "}
          <a href="/privacy/">Политике конфиденциальности</a>.
        </p>

        <h3>Как удалить аккаунт?</h3>
        <p>
          В приложении или на сайте откройте «Настройки» → «Удалить аккаунт» и
          подтвердите действие. Email, имя, пароль и сессии будут удалены. Если вы
          организатор семьи с другими участниками, права перейдут следующему участнику, а
          расходы останутся обезличенными. Если вы единственный участник — семья, расходы,
          категории и теги удалятся. Подробнее — в{" "}
          <a href="/privacy/">Политике конфиденциальности</a>.
        </p>

        <h3>Забыли пароль?</h3>
        <p>
          Автоматического восстановления пароля пока нет. Напишите на{" "}
          <a href="mailto:info@riabinin.net">info@riabinin.net</a> с адреса регистрации —
          поможем восстановить доступ.
        </p>

        <h3>Есть ли платные функции?</h3>
        <p>
          Сейчас приложение бесплатное, встроенных покупок и подписок нет. В бесплатной
          облачной версии можно хранить до 200 расходов; локальный режим без ограничений.
        </p>

        <h3>Где условия использования?</h3>
        <p>
          С <a href="/terms/">Условиями использования</a> можно ознакомиться на этой
          странице.
        </p>
      </section>

      <section id="english" lang="en" className="legal-section legal-section-en">
        <h2>Support (English)</h2>
        <p>
          If you need help with your account, family sharing or the app, email{" "}
          <a href="mailto:info@riabinin.net">info@riabinin.net</a>. We usually respond
          within 1–2 business days. Please include your account email and a short
          description of the issue; never send your password.
        </p>
        <h3>Frequently asked questions</h3>
        <p>
          <strong>Can I use the app offline without registration?</strong>
          <br />
          Yes. Tap “Вести без регистрации” on the welcome screen. Expenses, categories and
          tags stay on your device and work without internet.
        </p>
        <p>
          <strong>How do I share the budget with my family?</strong>
          <br />
          Create a family in the app or on the website, then open Settings and share the
          8-character invite code. Other members register and enter the code on the “Join”
          screen.
        </p>
        <p>
          <strong>Where is my data stored?</strong>
          <br />
          Local mode stores data only on your device. Cloud mode stores it on Timeweb
          Cloud servers in Russia and makes it available only to members of your family.
          See the <a href="/privacy/">Privacy Policy</a>.
        </p>
        <p>
          <strong>How do I delete my account?</strong>
          <br />
          Open Settings → Delete account and confirm. Your email, name, password and
          sessions are deleted. If you own a family with other members, ownership passes to
          the next member and your expenses remain anonymised. If you are the only member,
          the family and all its data are deleted. See the{" "}
          <a href="/privacy/">Privacy Policy</a>.
        </p>
        <p>
          <strong>Are there paid features?</strong>
          <br />
          The app is currently free and has no in-app purchases or subscriptions. The free
          cloud plan stores up to 200 expenses; local mode is unlimited.
        </p>
        <p>
          <a href="/terms/">Terms of Use</a>.
        </p>
      </section>
    </LegalPage>
  );
}

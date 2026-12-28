import type { Metadata } from "next";
import LegalPage from "@/components/LegalPage";

export const metadata: Metadata = {
  title: "Политика конфиденциальности — Семейный бюджет",
  description:
    "Как приложение «Семейный бюджет» обрабатывает и защищает данные пользователей.",
};

export default function PrivacyPage() {
  return (
    <LegalPage title="Политика конфиденциальности" updated="28 декабря 2026 г.">
      <section lang="ru" className="legal-section">
        <p>
          Настоящая Политика описывает, какие сведения обрабатываются в приложении
          «Семейный бюджет» (iOS, Android и веб-версия), с какой целью и как вы можете
          ими управлять. Оператор данных — Sergey Riabinin (Рябинин Сергей), контакт:{" "}
          <a href="mailto:info@riabinin.net">info@riabinin.net</a>.
        </p>

        <h2>1. Режимы работы приложения</h2>
        <p>
          <strong>Локальный режим (без регистрации).</strong> Расходы, категории, теги и
          имя профиля хранятся только на вашем устройстве и не передаются на сервер.
          Оператор не получает к ним доступа. Удалить такие данные можно удалением
          приложения или очисткой его данных в настройках устройства.
        </p>
        <p>
          <strong>Облачный режим (аккаунт и семья).</strong> Для входа используются email и
          пароль, а данные бюджета сохраняются на нашем сервере, чтобы их видели
          участники вашей семьи с разных устройств. Веб-версия хранит токен сессии в
          локальном хранилище браузера.
        </p>

        <h2>2. Какие данные обрабатываются</h2>
        <ul>
          <li>
            <strong>Аккаунт:</strong> email, отображаемое имя, хэш пароля (сам пароль мы не
            храним и не видим), хэш токена сессии.
          </li>
          <li>
            <strong>Семья:</strong> название семьи, код приглашения, роли и имена
            участников, связи «пользователь — семья».
          </li>
          <li>
            <strong>Бюджет:</strong> суммы, даты, категории, теги, комментарии, кто
            потратил, признак импорта из выписки.
          </li>
          <li>
            <strong>Технические данные:</strong> IP-адрес, время и user-agent запросов в
            журналах сервера — для защиты сервиса и диагностики ошибок.
          </li>
          <li>
            <strong>Аналитика использования:</strong> случайный идентификатор установки,
            идентификатор сессии, названия событий и экранов, тип платформы
            (iOS/Android/веб), версия приложения и ОС, ограниченные технические свойства
            события (например, тип фильтра, этап распознавания чека, код ошибки API) и
            идентификатор аккаунта, если вы вошли в облачный режим. В аналитику не
            включаются суммы, комментарии, названия магазинов, фото чеков, email и пароли.
          </li>
        </ul>
        <p>
          Мы не запрашиваем номера банковских карт, доступы к интернет-банку и иные
          платёжные реквизиты. Пожалуйста, не указывайте в комментариях к расходам
          паспортные данные и другую чувствительную информацию.
        </p>

        <h2>3. Цели и правовые основания</h2>
        <p>
          Данные обрабатываются для регистрации и входа, ведения и синхронизации
          семейного бюджета, отображения информации участникам вашей семьи, обеспечения
          безопасности, поддержки и исполнения требований закона. Данные также
          используются для продуктовой аналитики и улучшения приложения и сайта: какие
          экраны открывают пользователи, где возникают ошибки, какие функции
          востребованы. Правовые основания — исполнение договора (Условий
          использования), ваше согласие, законные интересы Оператора в улучшении сервиса
          и требования законодательства РФ.
        </p>

        <h2>4. Кому передаются данные</h2>
        <p>
          Данные бюджета видны только участникам семьи, которых вы пригласили. Для
          хранения используется инфраструктура хостинга Timeweb Cloud (серверы на
          территории РФ). Мы не продаём данные, не показываем рекламу и не используем
          сторонние системы аналитики или трекинга. Аналитика использования собирается
          собственной системой на нашем сервере и не передаётся третьим лицам. Передача
          возможна только по законному требованию уполномоченных органов.
        </p>

        <h2>5. Хранение и удаление</h2>
        <p>
          Данные облачного аккаунта хранятся, пока существует аккаунт. Резервные копии
          базы данных хранятся не дольше 14 дней и затем перезаписываются. События
          собственной аналитики хранятся не дольше 365 дней и автоматически удаляются.
          При удалении аккаунта привязка событий к аккаунту (идентификатор пользователя)
          удаляется; сами события остаются обезличенными до истечения срока хранения.
        </p>
        <p>
          <strong>Удалить аккаунт можно самостоятельно:</strong> в приложении или на сайте
          откройте «Настройки» → «Удалить аккаунт» и подтвердите действие. При удалении:
        </p>
        <ul>
          <li>удаляются email, отображаемое имя, пароль и все сессии аккаунта;</li>
          <li>
            если вы организатор семьи, где есть другие участники, права организатора
            переходят следующему участнику, а семья и её данные сохраняются;
          </li>
          <li>
            если вы единственный участник семьи, вместе с аккаунтом удаляются семья, все
            расходы, категории и теги;
          </li>
          <li>
            в семье с другими участниками добавленные вами расходы остаются в общем
            журнале, но обезличиваются — имя и привязка к аккаунту удаляются;
          </li>
          <li>локальные данные на устройстве не затрагиваются.</li>
        </ul>
        <p>
          Если нет доступа к аккаунту, напишите на{" "}
          <a href="mailto:info@riabinin.net">info@riabinin.net</a> с адреса регистрации —
          мы поможем удалить аккаунт после проверки.
        </p>

        <h2>6. Ваши права</h2>
        <p>
          Вы вправе запросить доступ к своим данным, исправить их, удалить, ограничить или
          возразить против обработки, отозвать согласие. Для этого свяжитесь с оператором
          по адресу <a href="mailto:info@riabinin.net">info@riabinin.net</a>. Мы отвечаем
          в течение 10 рабочих дней. Вы также можете обратиться в Роскомнадзор или суд в
          порядке, предусмотренном законодательством РФ.
        </p>

        <h2>7. Безопасность, дети, изменения</h2>
        <p>
          Соединение защищено HTTPS, пароли хранятся в виде bcrypt-хэшей, токены сессий —
          в виде SHA-256 хэшей; доступ к данным семьи проверяется на сервере при каждом
          запросе. Приложение не предназначено для детей младше 14 лет, и мы сознательно
          не собираем их данные.
        </p>
        <p>
          Мы можем обновлять Политику. Актуальная редакция всегда доступна на этой
          странице; при существенных изменениях мы уведомим в приложении или на сайте.
        </p>
        <p>
          Вопросы по обработке данных:{" "}
          <a href="mailto:info@riabinin.net">info@riabinin.net</a>.
        </p>
      </section>

      <section id="english" lang="en" className="legal-section legal-section-en">
        <h2>Privacy Policy (English)</h2>
        <p>
          This Policy explains what data the “Family Budget” app (iOS, Android and web) and
          the website at this domain process, why, and how you can manage it. The data
          controller is Sergey Riabinin, contact:{" "}
          <a href="mailto:info@riabinin.net">info@riabinin.net</a>. Last updated: December
          28, 2026.
        </p>

        <h3>Modes</h3>
        <p>
          <strong>Local mode (no registration).</strong> Expenses, categories, tags and the
          profile name are stored only on your device and are not sent to the controller.
          Delete the app or clear its data to remove them.
        </p>
        <p>
          <strong>Cloud mode (account and family).</strong> Email and password are used to
          sign in; budget data is stored on our server so members of your family can access
          it from different devices. The web app stores the session token in the browser’s
          local storage.
        </p>

        <h3>Data we process</h3>
        <ul>
          <li>Account: email, display name, bcrypt password hash, SHA-256 session token hash.</li>
          <li>Family: family name, invite code, member names and roles.</li>
          <li>Budget: amounts, dates, categories, tags, notes, spender and import flag.</li>
          <li>Technical: IP address, request time and user agent in server logs for security and diagnostics.</li>
          <li>
            Usage analytics: a random installation ID, session ID, event and screen names,
            platform (iOS/Android/web), app and OS versions, limited technical event
            properties (e.g. filter type, receipt-recognition stage, API error code) and
            your account ID when signed in. Analytics does not include amounts, notes,
            merchant names, receipt photos, email addresses or passwords.
          </li>
        </ul>
        <p>
          We do not request bank card numbers or online-banking credentials. Please do not
          put passports or other sensitive information into expense notes.
        </p>

        <h3>Purposes and legal bases</h3>
        <p>
          We process data to register and authenticate users, store and sync the family
          budget, show it to members of your family, keep the service secure, provide
          support and comply with law. We also use data for product analytics and to improve
          the app and website (which screens are used, where errors occur, which features
          are used). Legal bases are performance of the Terms of Use, your consent
          (acceptance of this Policy and the Terms), legitimate interests in security and
          improvement, and applicable Russian law.
        </p>

        <h3>Sharing</h3>
        <p>
          Budget data is visible only to the family members you invite. Storage is provided
          by Timeweb Cloud hosting (servers in Russia). We do not sell data, show ads or
          use third-party analytics or tracking. Usage analytics is collected by our own
          system on our server and is not shared with third parties. Disclosure is possible
          only where required by law.
        </p>

        <h3>Retention and deletion</h3>
        <p>
          Cloud account data is kept while the account exists. Database backups are kept
          for no more than 14 days. Usage analytics events are kept for no more than 365
          days and deleted automatically. When you delete your account, the link between
          analytics events and your account is removed; the events remain pseudonymous
          until their retention period expires. You can delete your account yourself in the
          app or on this website: Settings → Delete account. This deletes your email, display name,
          password and sessions. If you are a family owner and other members remain,
          ownership passes to the next member and the family data stays; if you are the
          only member, the family and all its expenses, categories and tags are deleted. In
          families with other members, expenses you added remain in the shared ledger but
          are anonymised (name and account link removed). Local data on your device is not
          affected. You can also email{" "}
          <a href="mailto:info@riabinin.net">info@riabinin.net</a> from your registered
          address for help.
        </p>

        <h3>Your rights</h3>
        <p>
          You may request access to, correction, deletion, restriction of or objection to
          processing, and withdraw consent by emailing{" "}
          <a href="mailto:info@riabinin.net">info@riabinin.net</a>. We respond within 10
          business days. You may also lodge a complaint with the competent data protection
          authority or a court.
        </p>

        <h3>Security, children, changes</h3>
        <p>
          Traffic is protected with HTTPS; passwords are stored as bcrypt hashes, session
          tokens as SHA-256 hashes; family access is checked on the server for every
          request. The app is not intended for children under 14, and we do not knowingly
          collect their data. We may update this Policy; the current version is always
          posted here.
        </p>
      </section>
    </LegalPage>
  );
}

import type { Metadata } from "next";
import LegalPage from "@/components/LegalPage";

export const metadata: Metadata = {
  title: "Условия использования — Семейный бюджет",
  description:
    "Условия использования приложения и сайта «Семейный бюджет».",
};

export default function TermsPage() {
  return (
    <LegalPage title="Условия использования" updated="26 декабря 2026 г.">
      <section lang="ru" className="legal-section">
        <p>
          Настоящие Условия регулируют использование приложения «Семейный бюджет» (iOS,
          Android) и веб-версии на этом сайте. Оператор сервиса — Sergey Riabinin
          (Рябинин Сергей), контакт:{" "}
          <a href="mailto:info@riabinin.net">info@riabinin.net</a>. Скачивая приложение,
          регистрируясь или пользуясь сервисом, вы принимаете эти Условия. Если вы не
          согласны с ними, не пользуйтесь сервисом.
        </p>

        <h2>1. Что делает сервис</h2>
        <p>
          «Семейный бюджет» — инструмент для личного и семейного учёта расходов:
          категории, теги, аналитика по месяцам, импорт банковских выписок в веб-версии.
          Сервис предоставляется «как есть» и не является банковской, бухгалтерской,
          налоговой или инвестиционной услугой; его расчёты не являются финансовой
          рекомендацией.
        </p>

        <h2>2. Режимы работы</h2>
        <p>
          <strong>Локальный режим.</strong> Работает без регистрации и интернета. Данные
          хранятся только на вашем устройстве; вы сами отвечаете за их сохранность и
          резервные копии. При удалении приложения или очистке данных они теряются.
        </p>
        <p>
          <strong>Облачный режим.</strong> Требует аккаунт и интернет. Данные семьи
          хранятся на нашем сервере и доступны участникам семьи, которых вы пригласили по
          коду. Не добавляйте в общий бюджет сведения третьих лиц без их согласия.
        </p>

        <h2>3. Аккаунт</h2>
        <ul>
          <li>Пользуйтесь сервисом, если вам исполнилось 14 лет.</li>
          <li>Указывайте достоверные данные и храните пароль в тайне.</li>
          <li>
            Вы отвечаете за действия, совершённые через ваш аккаунт; сообщайте о
            подозрительном доступе на <a href="mailto:info@riabinin.net">info@riabinin.net</a>.
          </li>
          <li>
            Один аккаунт может состоять только в одной семье. Организатор управляет
            названием семьи, кодом приглашения и исключением участников.
          </li>
        </ul>

        <h2>4. Удаление аккаунта</h2>
        <p>
          Вы можете в любой момент удалить аккаунт в «Настройках» приложения или сайта.
          Вместе с аккаунтом удаляются email, имя, пароль и сессии. Если вы организатор
          семьи с другими участниками, права переходят следующему участнику; если вы
          единственный участник — семья, расходы, категории и теги удаляются. В семье с
          другими участниками добавленные вами расходы остаются в общем журнале без
          указания вашего имени. Порядок описан в{" "}
          <a href="/privacy/">Политике конфиденциальности</a>. Восстановить удалённый
          аккаунт нельзя.
        </p>

        <h2>5. Допустимое использование</h2>
        <p>Вы соглашаетесь не:</p>
        <ul>
          <li>нарушать закон и права других людей;</li>
          <li>
            получать доступ к чужим аккаунтам, семьям и данным, взламывать или обходить
            ограничения сервиса;
          </li>
          <li>
            создавать чрезмерную нагрузку, использовать ботов, парсеры и автоматические
            запросы без разрешения;
          </li>
          <li>распространять вредоносный код и вмешиваться в работу сервиса;</li>
          <li>перепродавать или сдавать сервис в аренду третьим лицам.</li>
        </ul>

        <h2>6. Ваш контент</h2>
        <p>
          Введённые вами данные остаются вашими. Вы предоставляете оператору ограниченное
          право хранить, обрабатывать и отображать их участникам вашей семьи
          исключительно для работы сервиса. Мы не продаём эти данные и не используем их
          для рекламы.
        </p>

        <h2>7. Платные функции</h2>
        <p>
          Сейчас сервис бесплатен. Если в будущем появятся платные функции или подписка,
          условия, цена и срок будут показаны до покупки, а оплата в мобильных
          приложениях будет проходить через соответствующий магазин приложений (App
          Store, Google Play, RuStore) по его правилам. Управление подпиской и возвраты
          осуществляются через магазин, в котором она оформлена.
        </p>

        <h2>8. Доступность и изменения</h2>
        <p>
          Мы стараемся поддерживать стабильную работу, но не гарантируем, что сервис
          будет доступен непрерывно и без ошибок. Мы можем проводить обслуживание,
          менять или прекращать отдельные функции. Делайте резервные копии важных данных
          (например, выгружайте их вручную), так как потеря данных из-за сбоя возможна.
          При существенных изменениях этих Условий новая редакция публикуется на этой
          странице; продолжая пользоваться сервисом после изменений, вы принимаете их.
        </p>

        <h2>9. Магазины приложений</h2>
        <p>
          Если вы скачали приложение в App Store, Google Play или RuStore, вы также
          соблюдаете правила соответствующего магазина. Магазины не являются стороной
          этих Условий и не отвечают за работу сервиса. Apple Inc. и её подразделения
          являются третьими лицами — выгодоприобретателями этих Условий в части,
          касающейся приложения для iOS, и могут применять их к вам.
        </p>

        <h2>10. Ответственность</h2>
        <p>
          В максимальной степени, разрешённой законом, оператор не несёт ответственности
          за косвенные убытки, упущенную выгоду и потерю данных, а совокупная
          ответственность ограничена суммой, уплаченной вами за сервис за последние 12
          месяцев (либо нулём, если сервис бесплатный). Это не ограничивает права
          потребителя, которые действуют по обязательным нормам законодательства РФ.
        </p>

        <h2>11. Прекращение доступа</h2>
        <p>
          Вы можете прекратить использование сервиса в любой момент, удалив аккаунт или
          приложение. Мы можем приостановить или прекратить доступ при нарушении этих
          Условий, угрозе безопасности или по требованию закона, по возможности уведомив
          вас.
        </p>

        <h2>12. Применимое право и споры</h2>
        <p>
          Эти Условия регулируются законодательством Российской Федерации. Стороны
          стараются урегулировать споры переговорами; при неудаче спор рассматривается в
          компетентном суде с учётом обязательных прав потребителя. Вопросы принимаются
          на <a href="mailto:info@riabinin.net">info@riabinin.net</a>.
        </p>
      </section>

      <section id="english" lang="en" className="legal-section legal-section-en">
        <h2>Terms of Use (English)</h2>
        <p>
          These Terms govern the “Family Budget” app (iOS, Android) and the web version
          at this domain. The operator is Sergey Riabinin, contact:{" "}
          <a href="mailto:info@riabinin.net">info@riabinin.net</a>. By downloading the app,
          registering or using the service you accept these Terms. If you do not agree,
          please do not use the service. Last updated: December 26, 2026.
        </p>

        <h3>1. The service</h3>
        <p>
          “Family Budget” is a personal and family expense tracking tool (categories,
          tags, monthly analytics, bank statement import on the web). It is provided “as
          is” and is not a banking, accounting, tax or investment service and does not
          constitute financial advice.
        </p>

        <h3>2. Modes</h3>
        <p>
          Local mode works without registration or internet; data is stored only on your
          device and you are responsible for backups. Uninstalling the app or clearing its
          data removes it. Cloud mode requires an account and internet; family data is
          stored on our server and available to members you invite by code. Do not add
          other people’s data without their consent.
        </p>

        <h3>3. Accounts</h3>
        <p>
          You must be at least 14 years old. Provide accurate information, keep your
          password secret and notify{" "}
          <a href="mailto:info@riabinin.net">info@riabinin.net</a> about suspicious access.
          One account may belong to one family. The family owner manages the family name,
          invite code and removal of members.
        </p>

        <h3>4. Account deletion</h3>
        <p>
          You can delete your account at any time in Settings in the app or on this
          website. This removes your email, name, password and sessions. If you are an
          owner and other members remain, ownership passes to the next member; if you are
          the only member, the family and its expenses, categories and tags are deleted. In
          a family with other members, expenses you added remain in the shared ledger
          without your name. See the{" "}
          <a href="/privacy/">Privacy Policy</a>. Deleted accounts cannot be restored.
        </p>

        <h3>5. Acceptable use</h3>
        <p>
          You agree not to violate the law or the rights of others, access other accounts,
          families or data, bypass security, overload the service, use bots or scrapers
          without permission, distribute malware, interfere with the service, or resell or
          rent the service to third parties.
        </p>

        <h3>6. Your content</h3>
        <p>
          Data you enter remains yours. You grant the operator a limited right to store,
          process and display it to your family members solely to operate the service. We
          do not sell it or use it for advertising.
        </p>

        <h3>7. Paid features</h3>
        <p>
          The service is currently free. If paid features or subscriptions are introduced,
          their terms, price and duration will be shown before purchase, and purchases in
          mobile apps will be handled by the relevant app store (App Store, Google Play,
          RuStore) under its rules. Managing and refunding purchases is done through that
          store.
        </p>

        <h3>8. Availability and changes</h3>
        <p>
          We try to keep the service running reliably but do not guarantee uninterrupted
          or error-free operation. We may perform maintenance and change or discontinue
          features. Keep backups of important data, as data loss due to failure is
          possible. Updated Terms are posted on this page; continued use after changes
          means you accept them.
        </p>

        <h3>9. App stores</h3>
        <p>
          If you downloaded the app from the App Store, Google Play or RuStore, you also
          comply with that store’s rules. Stores are not parties to these Terms and are not
          responsible for the service. Apple Inc. and its subsidiaries are third-party
          beneficiaries of these Terms as they relate to the iOS app and may enforce them
          against you.
        </p>

        <h3>10. Liability</h3>
        <p>
          To the maximum extent permitted by law, the operator is not liable for indirect
          damages, lost profits or data loss, and total liability is limited to the amount
          you paid for the service in the last 12 months (or zero if the service is free).
          This does not limit mandatory consumer rights under Russian law.
        </p>

        <h3>11. Termination</h3>
        <p>
          You may stop using the service at any time by deleting your account or the app.
          We may suspend or terminate access for violations of these Terms, security
          threats or legal requirements, notifying you where possible.
        </p>

        <h3>12. Governing law and disputes</h3>
        <p>
          These Terms are governed by the laws of the Russian Federation. The parties
          will try to resolve disputes through negotiation; failing that, the dispute is
          heard by a competent court, taking mandatory consumer rights into account.
          Contact: <a href="mailto:info@riabinin.net">info@riabinin.net</a>.
        </p>
      </section>
    </LegalPage>
  );
}

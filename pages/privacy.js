import { PageSeo } from '@/components/SEO'
import siteMetadata from '@/data/siteMetadata'
import { useI18n } from '@/lib/i18n'

const sections = {
  en: [
    {
      title: 'Website and hosting',
      body:
        'Hub da Web publishes technical tutorials. Requests to the website may be processed by AWS S3 and CloudFront to deliver content, maintain service availability and security.',
    },
    {
      title: 'Advertising and analytics',
      body:
        'The website uses Google AdSense, Google Analytics and Plausible Analytics. Third-party services may process device information, pages visited, IP addresses and cookies or similar technologies, depending on their configuration and your choices. Advertising may be personalized where permitted.',
    },
    {
      title: 'Your choices',
      body:
        'You can manage cookies in your browser and use any privacy and consent controls provided on the website. You can also manage Google ad personalization through My Ad Center.',
    },
    {
      title: 'Comments and external links',
      body:
        'Some pages may offer third-party comment services or link to external websites. Their own privacy policies apply to interactions with those services.',
    },
    {
      title: 'Contact and rights',
      body:
        'For privacy questions or requests concerning your personal information, contact the site operator using the address below. Applicable rights and exceptions depend on your jurisdiction.',
    },
  ],
  'pt-BR': [
    {
      title: 'Site e hospedagem',
      body:
        'O Hub da Web publica tutoriais técnicos. As solicitações ao site podem ser processadas pelo AWS S3 e CloudFront para entregar conteúdo, manter a disponibilidade e a segurança do serviço.',
    },
    {
      title: 'Publicidade e análise de acesso',
      body:
        'O site utiliza Google AdSense, Google Analytics e Plausible Analytics. Serviços de terceiros podem processar informações do dispositivo, páginas visitadas, endereços IP e cookies ou tecnologias similares, conforme suas configurações e escolhas. A publicidade pode ser personalizada quando permitido.',
    },
    {
      title: 'Suas escolhas',
      body:
        'Você pode gerenciar cookies no navegador e utilizar os controles de privacidade e consentimento disponibilizados no site. Também pode gerenciar a personalização de anúncios do Google na Minha Central de Anúncios.',
    },
    {
      title: 'Comentários e links externos',
      body:
        'Algumas páginas podem disponibilizar comentários de terceiros ou links para outros sites. As políticas desses serviços se aplicam às interações realizadas neles.',
    },
    {
      title: 'Contato e direitos',
      body:
        'Para dúvidas sobre privacidade ou solicitações referentes a seus dados pessoais, entre em contato com o responsável pelo site pelo endereço abaixo. Os direitos e exceções aplicáveis dependem da sua jurisdição.',
    },
  ],
}

export default function Privacy() {
  const { locale, t, isPortuguese } = useI18n()
  return (
    <>
      <PageSeo title={t.privacy + ' | Hub da Web'} description={t.privacy} />
      <article className="py-8 prose dark:prose-dark max-w-none">
        <h1>{t.privacy}</h1>
        {sections[locale].map((section) => (
          <section key={section.title}>
            <h2>{section.title}</h2>
            <p>{section.body}</p>
          </section>
        ))}
        <p>
          <a href={`mailto:${siteMetadata.email}`}>{siteMetadata.email}</a>
        </p>
        <h2>{isPortuguese ? 'Informações adicionais' : 'Additional information'}</h2>
        <ul>
          <li>
            <a href="https://policies.google.com/technologies/partner-sites">Google</a>
          </li>
          <li>
            <a href="https://myadcenter.google.com/">My Ad Center</a>
          </li>
          <li>
            <a href="https://plausible.io/privacy">Plausible</a>
          </li>
        </ul>
      </article>
    </>
  )
}

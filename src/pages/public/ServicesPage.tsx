import { PageIntro } from '@/components/sections/PageIntro'
import { RequestKinds } from '@/components/sections/RequestKinds'
import { Services } from '@/components/sections/Services'
import { ProjectTypes } from '@/components/sections/ProjectTypes'
import { WhyUs } from '@/components/sections/WhyUs'
import { CtaBand } from '@/components/sections/CtaBand'
import { useTitle } from '@/lib/hooks'

export default function ServicesPage() {
  useTitle('Services')
  return (
    <>
      <PageIntro
        eyebrow="Adeegyada aan bixino"
        title="Matching, coordination and follow-up, so you can focus on the build"
        lead="For construction, we match you with a vetted builder, agree the budget with them and keep you updated with progress photos and videos. Our team can also help you find land to buy or a house to rent."
      />
      <RequestKinds />
      <Services />
      <ProjectTypes />
      <WhyUs />
      <div className="py-20">
        <CtaBand />
      </div>
    </>
  )
}

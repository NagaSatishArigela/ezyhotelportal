import { useEffect, useState } from 'react'
import { useNavigate, useRouterState } from '@tanstack/react-router'
import { useShallow } from 'zustand/react/shallow'
import { Shield } from 'lucide-react'
import { EzyMark, EzyWordmark } from '@/components/brand/EzyLogo'
import { toast } from 'sonner'
import { useOnboardingStore } from '@/store/onboarding.store'
import { StepProgress } from '@/components/shared/StepProgress'
import { AutoSaveIndicator } from '@/components/shared/AutoSaveIndicator'
import { Button } from '@/components/ui/button'
import { AccountMenu } from '@/components/shared/AccountMenu'
import { SupportContact } from '@/components/shared/SupportContact'

const WIZARD_STEPS = [
  { number: 1, label: 'Account & owner',  sublabel: 'Identity verified' },
  { number: 2, label: 'Property info',    sublabel: 'Name, address, type' },
  { number: 3, label: 'Media & gallery',  sublabel: 'Photos, cover image' },
  { number: 4, label: 'Rooms & pricing',  sublabel: 'Inventory setup' },
  { number: 5, label: 'Documents & KYC',  sublabel: 'GST, PAN, ownership' },
  { number: 6, label: 'Bank & payouts',   sublabel: 'Where money lands' },
  { number: 7, label: 'Review & submit',  sublabel: 'Final confirmation' },
]

interface WizardShellProps {
  children: React.ReactNode
  onBack?: () => void
  onNext?: () => void
  nextLabel?: string
  backLabel?: string
  nextLoading?: boolean
  nextDisabled?: boolean
  hideFooter?: boolean
}

export function WizardShell({
  children,
  onBack,
  onNext,
  nextLabel = 'Continue',
  backLabel = 'Back',
  nextLoading = false,
  nextDisabled = false,
  hideFooter = false,
}: WizardShellProps) {
  const { currentStep, completedSteps, setCurrentStep, completeStep, onBeforeNext } = useOnboardingStore(
    useShallow((s) => ({
      currentStep: s.currentStep,
      completedSteps: s.completedSteps,
      setCurrentStep: s.setCurrentStep,
      completeStep: s.completeStep,
      onBeforeNext: s.onBeforeNext,
    }))
  )
  const navigate = useNavigate()
  const pathname = useRouterState({ select: (s) => s.location.pathname })
  const routeStep = Number(pathname.match(/\/step(\d+)$/)?.[1])
  const activeStep = Number.isInteger(routeStep) && routeStep >= 1 && routeStep <= WIZARD_STEPS.length
    ? routeStep
    : currentStep

  const [isSaving, setIsSaving] = useState(false)

  useEffect(() => {
    if (activeStep !== currentStep) setCurrentStep(activeStep)
  }, [activeStep, currentStep, setCurrentStep])

  const handleBack = onBack ?? (activeStep > 1
    ? () => navigate({ to: `/owner/onboarding/step${activeStep - 1}` as never })
    : undefined)

  const defaultNext = async () => {
    if (onBeforeNext) {
      setIsSaving(true)
      try {
        await onBeforeNext()
      } catch (err) {
        const isValidation = err instanceof Error && 'isValidation' in err
        toast.error(isValidation ? err.message : 'Failed to save progress. Please try again.')
        setIsSaving(false)
        return
      }
      setIsSaving(false)
    }
    completeStep(activeStep)
    if (activeStep >= WIZARD_STEPS.length) {
      navigate({ to: '/owner/status' })
      return
    }
    navigate({ to: `/owner/onboarding/step${activeStep + 1}` as never })
  }

  const handleNext = onNext ?? defaultNext

  return (
    <div data-testid="wizard-shell" className="fixed inset-0 overflow-hidden bg-navy-50">
      <aside data-testid="wizard-sidebar" className="fixed inset-y-0 left-0 hidden w-80 min-h-0 lg:flex flex-col bg-white border-r border-border">
        <div className="flex h-16 shrink-0 items-center gap-2 px-7 border-b border-border">
          <EzyMark size={30} className="shrink-0" />
          <div>
            <EzyWordmark className="font-display font-bold text-base" />
            <span className="text-navy-400 font-normal text-sm ml-1">for partners</span>
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto thin-scroll px-7 pt-7 pb-4">
          <p className="text-[11px] text-navy-400 uppercase font-bold tracking-[0.6px] mb-2">
            List your property
          </p>
          <h2 className="font-display font-semibold text-[22px] text-navy-900 leading-tight mb-1.5">
            Set up takes about 12 minutes
          </h2>
          <p className="text-[13.5px] text-navy-500 leading-relaxed mb-6">
            You can save and return any time. We typically verify within 24 hours.
          </p>
          <StepProgress steps={WIZARD_STEPS} currentStep={activeStep} completedSteps={completedSteps} />
        </div>

        <div data-testid="wizard-help" className="shrink-0 px-7 py-5 border-t border-border">
          <div className="flex items-center gap-2 mb-1">
            <Shield size={14} className="text-navy-500" aria-hidden />
            <span className="text-sm font-semibold text-navy-700">Need help?</span>
          </div>
          <p className="text-xs text-navy-500 leading-relaxed">
            Save and exit any time. The EzyHotels onboarding team checks every listing and will contact you if anything is missing<SupportContact />.
          </p>
        </div>
      </aside>

      <div data-testid="wizard-content" className="fixed inset-y-0 left-0 right-0 lg:left-80 min-h-0 min-w-0 overflow-hidden">
        <header data-testid="wizard-header" className="absolute inset-x-0 top-0 flex h-16 items-center justify-between bg-white border-b border-border px-6">
          <div className="flex items-center gap-3">
            <span className="lg:hidden text-sm font-semibold text-navy-700">
              Step {activeStep} of {WIZARD_STEPS.length}
            </span>
            <AutoSaveIndicator />
          </div>
          <div className="hidden max-lg:flex flex-1 mx-4 h-1.5 bg-navy-100 rounded-full overflow-hidden">
            <div
              className="h-full bg-primary-600 transition-all duration-300 rounded-full"
              style={{ width: `${(activeStep / WIZARD_STEPS.length) * 100}%` }}
            />
          </div>
          <AccountMenu showName={false} />
        </header>

        <main data-testid="wizard-main" className="absolute inset-x-0 top-16 bottom-[79px] overflow-y-auto overscroll-contain thin-scroll">
          <div className="max-w-[920px] mx-auto px-6 lg:px-12 pt-8 pb-10">
            {children}
          </div>
        </main>

        {!hideFooter && (
          <div data-testid="wizard-footer" className="absolute inset-x-0 bottom-0 min-h-[79px] bg-white border-t border-border px-3 sm:px-6 lg:px-12 py-[18px] flex flex-nowrap items-center gap-2 sm:gap-3">
            {handleBack ? (
              <Button variant="secondary" onClick={handleBack} type="button">{backLabel}</Button>
            ) : (
              <div className="w-24" />
            )}
            <span className="hidden sm:inline text-xs text-navy-400">Step {activeStep} of {WIZARD_STEPS.length}</span>
            <div className="flex-1" />
            <Button variant="outline" type="button" onClick={() => navigate({ to: "/owner/status" })}>
              Save & exit
            </Button>
            {activeStep < WIZARD_STEPS.length && (
              <Button variant="primary" type="submit" onClick={handleNext} loading={nextLoading || isSaving} disabled={nextDisabled || isSaving}>
                {nextLabel} &rarr;
              </Button>
            )}
          </div>
        )}
      </div>
    </div>
  )
}

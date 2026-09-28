import { SectionPlaceholder } from '../components/SectionPlaceholder';
import { ScreenContainer } from '../components/ScreenContainer';

export function DashboardScreen() {
  return (
    <ScreenContainer>
      <SectionPlaceholder
        title="Dashboard"
        description="A quick view of your schedules, spending, reminders, and goals will appear here."
      />
    </ScreenContainer>
  );
}

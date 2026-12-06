import { BookShootView } from './BookShootView';
import { usePageLoading } from '@/hooks/use-page-loading';
import { useBookShootController } from './useBookShootController';

const BookShoot = () => {
  const controller = useBookShootController();
  usePageLoading(controller.editShootLoading);
  return <BookShootView controller={controller} />;
};

export default BookShoot;

<?php

namespace Custom\Plugin\System\Hello\Extension;

defined('_JEXEC') or die;

use Joomla\CMS\Plugin\CMSPlugin;
use Joomla\Event\Event;
use Joomla\Event\SubscriberInterface;

/**
 * Adds an "X-Hello: world" response header to every front-end page.
 * Check with: curl -sI http://<site>/ | grep -i x-hello
 */
final class Hello extends CMSPlugin implements SubscriberInterface
{
    public static function getSubscribedEvents(): array
    {
        return ['onAfterRender' => 'addHeader'];
    }

    public function addHeader(Event $event): void
    {
        $app = $this->getApplication();

        if ($app->isClient('site')) {
            $app->setHeader('X-Hello', 'world', true);
        }
    }
}

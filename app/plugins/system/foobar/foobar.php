<?php
/**
 * System plugin: prints "foobar" at the top of every front-end page.
 */

defined('_JEXEC') or die;

use Joomla\CMS\Factory;
use Joomla\CMS\Plugin\CMSPlugin;

class PlgSystemFoobar extends CMSPlugin
{
    /** @var \Joomla\CMS\Application\CMSApplication */
    protected $app;

    /**
     * Runs after the full page has been rendered, just before it is sent to the browser.
     */
    public function onAfterRender()
    {
        // Front-end HTML pages only (skip /administrator, JSON, RSS, ...).
        if (!$this->app->isClient('site') || Factory::getDocument()->getType() !== 'html') {
            return;
        }

        $html = $this->app->getBody();

        // Insert right after the opening <body ...> tag.
        $html = preg_replace('/<body[^>]*>/i', '$0<div class="foobar">foobar</div>', $html, 1);

        $this->app->setBody($html);
    }
}

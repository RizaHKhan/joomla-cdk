<?php

/**
 * Registers the plugin with Joomla's dependency injection container (Joomla 4+).
 */

defined('_JEXEC') or die;

use Custom\Plugin\System\Hello\Extension\Hello;
use Joomla\CMS\Extension\PluginInterface;
use Joomla\CMS\Factory;
use Joomla\CMS\Plugin\PluginHelper;
use Joomla\DI\Container;
use Joomla\DI\ServiceProviderInterface;
use Joomla\Event\DispatcherInterface;

return new class () implements ServiceProviderInterface {
    public function register(Container $container): void
    {
        $container->set(
            PluginInterface::class,
            function (Container $container) {
                $plugin = new Hello(
                    $container->get(DispatcherInterface::class),
                    (array) PluginHelper::getPlugin('system', 'hello')
                );
                $plugin->setApplication(Factory::getApplication());

                return $plugin;
            }
        );
    }
};
